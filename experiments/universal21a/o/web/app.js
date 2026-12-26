'use strict'
const $=id=>document.getElementById(id)
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:2}):'—'
const at=t=>'T'+fmt(t)
const sign=n=>(n>0?'+':'')+fmt(n)
const pct=n=>n==null?'—':n>=19.995&&n<20?'＜20%':sign(n)+'%'
const mark=n=>'<b class="'+(n<0?'negative':'positive')+'">'+sign(n)+'</b>'
const escapeText=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const table=(head,rows)=>'<table><thead><tr>'+head.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const names=['V21.O','V10','Counter+'],hues=['n','v','c']
const colors={'V18.C':'#ffc574','V21.A':'#78e8bf','V10':'#87baff'}
const curves=['#017557','#285ca2','#bf6300']
const siteState={pause:'停損',active:'採運',seen:'已探',stale:'待複查',danger:'高風險',transit:'中繼',closed:'封閉'}
const reason={open:'開線',scale:'增車',replace:'接班',collect:'取貨',reserve:'預約',scout:'偵察',recover:'復產'}
const role={rm:'外礦工',rc:'運輸車',rv:'預約兵',scout:'偵察兵'}
const mode={defend:'防守',escort:'護航',raid:'攔截',survey:'偵察',wait:'等待'}
const stops={start:'開局',firstSeen:'發現鄰房',open:'第一線',income:'首筆回款',renew:'再投資',growth:'第二線',clash:'首次交火',retaliation:'反擊訊號',firstStop:'首次停損',firstShift:'首次轉投',end:'終局'}
const value=(s,l)=>s.upgrades+l.liquid+(l.creepValue+l.spawningValue+l.builtValue)/2
const goal=(v,c)=>Math.max(Math.ceil(2.4*v)/2,c+.5)
const label=i=>names[current.roles.indexOf(i)]
const scores=f=>current.roles.map(i=>value(f.scores[i],f.ledger[i]))
const threshold=f=>{const [,b,c]=scores(f);return goal(b,c)}
let current,tri,frame,time=1,rows=[],token=0,animation=0,orders=[],manifest
const sample=t=>tri.frames[Math.min(tri.frames.length-1,Math.ceil((t<=1?0:t)/50))]
const key=()=>('screeps-o-note-'+current.seed)
function summary(){
 const n=rows.length,pass=rows.filter(x=>x.passed).length,lead=rows.filter(x=>x.vsV10).length,beat=rows.filter(x=>x.beatsThird).length
 const best=rows.slice().sort((a,b)=>b.marginPct-a.marginPct)[0]
 const low=rows.slice().sort((a,b)=>a.marginPct-b.marginPct)[0]
 $('target').textContent='雙達標 '+pass+' / '+n+'　逐圖查看 ↓'
 $('intro').textContent='官方引擎 '+rows[0].engine+'　·　'+n+' / '+manifest.planned+' 張圖完成　·　'+lead+' 局領先 V10 至少 20%，'+beat+' 局勝過 Counter+。'
 $('summary').textContent='對 V10 的領先幅度從 '+pct(low.marginPct)+' 到 '+pct(best.marginPct)+'。'+(pass===manifest.planned?'每張圖都通過兩個門檻。':'還有 '+(n-pass)+' 張已完成的圖未通過兩個門檻。')
 $('limits').textContent='沿用 V21.N 的 '+manifest.planned+' 張圖，每張圖的地形、三方起點和兩個對手的程式都由雜湊及座次核對。本輪是已知地圖複測，沒有同圖換位，也沒有逐項關閉功能，因此無法把分差單獨歸因給某項功能。'
 const mean=k=>rows.reduce((sum,r)=>sum+r[k],0)/n
 const fields={Local:'主房採量',External:'外礦採量',Returned:'外礦淨回運',Spawn:'孵化總額',Military:'　其中攔截與護衛',Recon:'　其中軍事偵察',Construction:'主房建造支出',Repair:'主房維修支出',Deaths:'遭攻擊後死亡數',Upgrades:'升級點',Liquid:'期末持有能源',Units:'單位剩餘與孵化中價值',Built:'完工建築價值',Total:'經濟總值'}
 const balance=Object.entries(fields).map(([k,name])=>{
  const [a,b,c]=(k==='Total'?['candidate','v10','third']:['n','v10','counter'].map(q=>q+k)).map(mean)
  return [name,fmt(a),fmt(b),fmt(c),sign(a-b),sign(a-c)]
 })
 $('accountsTable').innerHTML=table(['項目','V21.O','V10','Counter+','O − V10','O − Counter+'],balance)
 const diff=k=>sign(mean('n'+k)-mean('v10'+k))
 $('reading').textContent='相較 V10，平均每場淨回運 '+diff('Returned')+'，主採 '+diff('Local')+'，孵化支出 '+diff('Spawn')+'，升級點 '+diff('Upgrades')+'。'
 $('board').innerHTML=table(['地圖 ↗','V21.O','V10','Counter+','對 V10','對 Counter+','已收回款','外礦差額','雙達標'],rows.map(r=>[
  '<button data-seed="'+r.seed+'">'+r.seed+'</button>',fmt(r.candidate),fmt(r.v10),fmt(r.third),'<b class="'+(r.vsV10?'positive':'negative')+'">'+pct(r.marginPct)+'</b>',mark(r.vsCounterPlus),
  fmt(r.back),mark(r.surplus),r.passed?'<b class="positive">通過</b>':'差 '+fmt(r.shortfall)]))
 $('pressureTable').innerHTML=table(['地圖','外房峰值','多線 tick','再投資','我方軍費','對手軍費','反制 tick','反制攻擊','我方戰損'],rows.map(r=>['<button data-seed="'+r.seed+'">'+r.seed+'</button>',fmt(r.peakActive),fmt(r.multiTicks),fmt(r.reinvest),fmt(r.nMilitary),fmt(r.counterMilitary),fmt(r.retaliationTicks),fmt(r.retaliationShots),fmt(r.nDeaths)]))
 const link=(r,t)=>t?'<button data-seed="'+r.seed+'" data-jump="'+t+'">'+at(t)+'</button>':'—'
 const sum=k=>rows.reduce((n,r)=>n+r[k],0)
 const improvements=rows.filter(r=>r.scoreDelta>0).length
 const totalChange=100*sum('scoreDelta')/sum('baseScore')
 const cards=[
  [improvements+' / '+n+' 局總值提高','我方合計 '+pct(totalChange)+'，平均每場 '+sign(mean('scoreDelta'))+'。'],
  ['外礦差額 '+sign(mean('surplus')-mean('baseSurplus')),'每場回款 '+sign(mean('back')-mean('baseBack'))+'，外礦孵化 '+sign(mean('paid')-mean('basePaid'))+'。'],
  ['升級點 '+sign(mean('nUpgrades')-mean('baseUpgrades')),'每場孵化總額 '+sign(mean('nSpawn')-mean('baseSpawn'))+'，其中軍費 '+sign(mean('nMilitary')-mean('baseMilitary'))+'。']
 ]
 $('findings').innerHTML=cards.map(([top,msg])=>'<div><strong>'+top+'</strong><p>'+msg+'</p></div>').join('')
 $('pairs').innerHTML=table(['地圖 ↗','V21.N ↗','V21.O','我方總值變化','外礦差額變化','升級點變化','對 V10 領先幅度','雙達標'],rows.map(r=>[
   '<button data-seed="'+r.seed+'">'+r.seed+'</button>','<a href="../v21n/#'+r.seed+'/20000/-1" target="_blank" rel="noopener">'+fmt(r.baseScore)+'</a>',fmt(r.candidate),mark(r.scoreDelta),mark(r.surplus-r.baseSurplus),mark(r.nUpgrades-r.baseUpgrades),pct(r.baseMarginPct)+' → '+pct(r.marginPct),(r.basePassed?'是':'否')+' → '+(r.passed?'是':'否')
 ]))
 $('capitalSummary').textContent='共停損 '+fmt(sum('stops'))+' 次，轉投 '+fmt(sum('redirects'))+' 筆，合計 '+fmt(sum('shifted'))+' 能源'
 $('capitalTable').innerHTML=table(['地圖 ↗','首次停損','首次轉投','停損次數','轉投筆數','轉投金額'],rows.map(r=>[
   '<button data-seed="'+r.seed+'">'+r.seed+'</button>',link(r,r.firstStop),link(r,r.firstShift),fmt(r.stops),fmt(r.redirects),fmt(r.shifted)
 ]))
 const split=[['near','相鄰外房'],['center','中央 W2N2'],['far','其他非相鄰外房']]
 $('sectors').innerHTML=table(['位置','正收益房次','孵化總額','回款總額','總差額','每房次平均'],split.map(([k,v])=>{
  const count=sum(k+'Count'),paid=sum(k+'Paid'),back=sum(k+'Back')
  return [v,sum(k+'Positive')+' / '+count,fmt(paid),fmt(back),mark(back-paid),count?mark((back-paid)/count):'—']
 }))
 $('where').textContent='中央房共投入 '+fmt(sum('centerPaid'))+'，回收 '+fmt(sum('centerBack'))+'。與 V21.N 相比，投入 '+sign(sum('centerPaid')-sum('baseCenterPaid'))+'，回款 '+sign(sum('centerBack')-sum('baseCenterBack'))+'。點下方地圖，在 T10,000 看中央房的車隊與敵情。'
 $('centerList').innerHTML=rows.map(r=>'<button data-seed="'+r.seed+'" data-jump="10000" data-focus="4">'+r.seed+'　'+sign(r.centerBack-r.centerPaid)+'</button>').join('')
 $('pipeline').innerHTML=table(['地圖','首筆回款','首次再投入','回本時間','最長空窗','空窗起點','後段回款／tick','後段收支'],rows.map(r=>[
   '<button data-seed="'+r.seed+'">'+r.seed+'</button>',link(r,r.income),link(r,r.renew),link(r,r.payback),fmt(r.gap),link(r,r.gapFrom),fmt(r.lateIncomeRate),mark(r.lateSurplus)]))
 $('spending').innerHTML=table(['地圖','外礦工','運輸車','預約兵','偵察兵','孵化總額','回款','差額'],rows.map(r=>['<button data-seed="'+r.seed+'">'+r.seed+'</button>',fmt(r.miner),fmt(r.truck),fmt(r.reserver),fmt(r.scout),fmt(r.paid),fmt(r.back),mark(r.surplus)]))
 $('seed').innerHTML=rows.map(r=>'<option value="'+r.seed+'">'+r.seed+'</option>').join('')
 $('fixture').hidden=!manifest.fixture
}
const why=stop=>stop.reason==='dry'?'遲未回款':'回款偏低'
function historyOfCapital(){
 $('ledgerSeed').textContent=current.seed
 const events=[],seen=new Set()
 for(const f of tri.frames){
  for(const key of ['stop','shift']){
   const e=f.switchI.n[key]
   if(!e)continue
   const id=[key,e.at,e.room||e.from].join('-')
   if(seen.has(id))continue
   seen.add(id)
   const stop=key==='stop'
   const name=stop?e.room:e.to
   const label=stop?'停損 '+e.room+' · '+why(e):'轉投 '+e.from+' → '+e.to
   const description=stop?'回款 '+fmt(e.back)+' ／ 投入 '+fmt(e.paid)+'（'+fmt(e.back/e.paid*100)+'%）':(role[e.role]||'單位')+' '+fmt(e.cost)
   events.push({time:f.tick,at:e.at,room:tri.rooms.indexOf(name),key,label,description})
  }
 }
 events.sort((a,b)=>a.at-b.at)
 $('decisions').innerHTML=events.map(e=>'<button data-t="'+e.time+'" data-room="'+e.room+'" class="'+e.key+'"><b>'+at(e.at)+'</b>'+escapeText(e.label)+'<span>'+e.description+'</span></button>').join('')||'這一局沒有取樣到停損或轉投。'
}
function timeline(){
 const r=current
 historyOfCapital()
 $('which').textContent='地圖 '+r.seed
 $('phase').innerHTML=table(['時間 ↗','V21.O','V10','Counter+','距門檻','淨回運','軍費','回款','外礦孵化'],r.points.map(p=>{
  const [a,b,c]=p.scores
  return ['<button data-t="'+p.tick+'">'+at(p.tick)+'</button>',fmt(a),fmt(b),fmt(c),mark(a-goal(b,c)),fmt(p.returned),fmt(p.military),fmt(p.back),fmt(p.paid)]
 }))
 const events=Object.entries(stops).map(([k,v])=>[k==='start'?1:k==='end'?r.n:r[k],v]).filter(x=>x[0])
 $('stops').innerHTML=events.sort((a,b)=>a[0]-b[0]).map(([t,v])=>'<button data-t="'+t+'" title="'+at(t)+'">'+v+'</button>').join('')
 orders=[...new Map(tri.frames.map(f=>f.switchI.n?.last).filter(Boolean).map(x=>[x.at,x])).values()]
 $('orders').innerHTML=orders.length?orders.map(x=>'<button data-t="'+x.at+'" data-room="'+tri.rooms.indexOf(x.room)+'"><b>'+at(x.at)+'</b>'+escapeText(x.room)+' · '+(reason[x.reason]||'調度')+' '+(role[x.role]||'')+'<span>造價 '+fmt(x.cost)+'　預期 '+sign(x.gain)+'</span></button>').join(''):'本局取樣沒有外礦訂單。'
 document.querySelectorAll('[data-seed]').forEach(b=>b.closest('tr')?.classList.toggle('current',Number(b.dataset.seed)===r.seed))
}
function notebook(){
 const n=frame.switchI.n,own=frame.switchI.counter||{},other=frame.switchI.enemy||{}
 const [a,b,c]=current.roles,s=frame.scores[a],values=scores(frame)
 const past=sample(Math.max(1,time-500)),age=time-past.tick
 const net=n.back-n.paid
 $('standing').textContent=values[0]>=threshold(frame)?'目前雙達標':'離門檻還差 '+fmt(threshold(frame)-values[0])
 $('live').innerHTML=table(['玩家','RCL','總值','淨回運','軍費','戰損'],current.roles.map((i,k)=>[
   '<span class="'+hues[k]+'">'+names[k]+'</span>',frame.scores[i].rcl,fmt(values[k]),fmt(frame.scores[i].returned),fmt(metric(frame,i,'military')),fmt(frame.ledger[i].attackDeaths)]))
 $('wallet').innerHTML=[['已收回款',fmt(n.back)],['外礦孵化',fmt(n.paid)],['回款差額',mark(net)],['再投資',fmt(n.reinvest)]].map(([k,v])=>'<div>'+k+'<strong>'+v+'</strong></div>').join('')
 $('pace').textContent=age?'近 '+fmt(age)+' tick　回款 '+fmt((n.back-past.switchI.n.back)/age)+' / tick':'等待第一筆記錄'
 const base=current.baseCurve[time===1?0:time/50]
 $('difference').innerHTML='同圖同刻　V21.N '+fmt(base)+'　→　V21.O '+fmt(values[0])+'　'+mark(values[0]-base)
 $('previous').href='../v21n/#'+current.seed+'/'+time+'/'+$('zoom').value
 const latest=n.last
 const stop=n.stop,shift=n.shift
 const stopped=n.sites.filter(s=>s.until>time)
 const message=[]
 if(stopped.length)message.push('暫停投資　'+stopped.map(s=>s.name+' 至 '+at(s.until)).join('、'))
 if(stop)message.push(at(stop.at)+'　'+stop.room+' '+why(stop)+'，本期投入 '+fmt(stop.paid)+'，回款 '+fmt(stop.back)+'（'+fmt(stop.back/stop.paid*100)+'%）。')
 if(shift)message.push(at(shift.at)+'　'+shift.from+' → '+shift.to+'，轉投'+(role[shift.role]||'單位')+' '+fmt(shift.cost)+'。')
 $('decision').innerHTML='<strong>停損 '+fmt(n.stops??0)+' 次　轉投 '+fmt(n.redirects??0)+' 筆　'+fmt(n.shifted??0)+' 能源</strong>'+message.map(t=>'<p>'+escapeText(t)+'</p>').join('')
 $('prompt').textContent=latest?at(latest.at)+'，'+(reason[latest.reason]||'調度')+' '+latest.room+'，派出'+(role[latest.role]||'單位')+'花了 '+fmt(latest.cost)+'。預期淨額 '+sign(latest.gain)+'。'+(other.retaliation?'對手正在反制，要把下一筆錢留給護衛嗎？':'還有哪條線值得追加？'):'還沒有外礦訂單。先看哪一房有貨，再看敵人離礦口多近。'
 $('pivot').textContent='地圖 '+current.seed+'　／　'+at(time)+'　·　三方同刻'
 const cards=[
  ['已看過 '+fmt(n.seen)+' 間外房',n.active?.length?'已派工 '+n.active.join('、')+'。':'目前沒有派工中的採運線。','軍事調度為'+(mode[own.mode]||'等待')+(own.priority?'，目標 '+own.priority:'')+'。'],
  ['專注採運與升級','外採 '+fmt(frame.scores[b].remoteHarvest)+'，淨回運 '+fmt(frame.scores[b].returned)+'。','主房採量 '+fmt(frame.scores[b].harvest-frame.scores[b].remoteHarvest)+'，升級 '+fmt(frame.scores[b].upgrades)+'。'],
  [other.retaliation?'對威脅方反制':(mode[other.mode]||'等待'),other.priority?'目前優先處理 '+other.priority+'。':'目前未指定優先房。','對我方累計造成 '+fmt(frame.account.combat[c][a].damage)+' 傷害，本幀發出 '+fmt(other.retaliatoryShots||0)+' 次反制攻擊。']
 ]
 $('brief').innerHTML=cards.map(([title,first,last],i)=>'<article class="paper"><h3><span class="'+hues[i]+'">'+names[i]+'</span>　'+escapeText(title)+'</h3><p>'+escapeText(first+last)+'</p></article>').join('')
 $('offers').innerHTML=n.sites.length?table(['房間 ↗','狀態','看見','火力','現貨','預估淨額','造價','回款','回款−造價'],n.sites.map(o=>[
  '<button data-room="'+tri.rooms.indexOf(o.name)+'" aria-pressed="'+($('zoom').value===String(tri.rooms.indexOf(o.name)))+'">'+escapeText(o.name)+'</button>',
  siteState[o.state]||'—',o.seen?at(o.seen):'—',fmt(o.threat),fmt(o.stock),Number.isFinite(o.net)?mark(o.net):'—',fmt(o.paid),fmt(o.back),mark(o.back-o.paid)])):'正在偵察，這一幀尚無可估值的礦線。'
 for(const b of document.querySelectorAll('[data-t]'))b.setAttribute('aria-pressed',String(+b.dataset.t===(b.closest('#orders')?latest?.at:time)))
}
function render(){
 $('time').value=time===1?0:time/50
 $('clock').textContent=at(time)+' / '+fmt(current.n)
 const focus=+$('zoom').value
 const holds=frame.holders[focus]
 $('stamp').textContent=focus===-1?'九房全景':tri.rooms[focus]+(holds>=0?'　'+label(holds)+' 預約中':'　點房間回全景')
 drawMap();drawTrend();notebook()
}
function share(){
 const hash='#'+[current.seed,time,$('zoom').value].join('/')
 if(location.hash!==hash)history.replaceState(null,'',hash)
}
function pause(){
 if(animation)cancelAnimationFrame(animation)
 animation=0
 $('play').textContent='播放'
}
function seek(t,focus,scroll=false){
 if(!tri)return
 pause()
 if(Number.isInteger(focus)&&focus>=-1&&focus<tri.rooms.length)$('zoom').value=focus
 frame=sample(Math.min(current.n,Math.max(1,t||1)));time=frame.tick;render();share()
 if(scroll)$('field').scrollIntoView()
}
function play(){
 if(!tri)return
 if(animation){pause();share();return}
 if(time>=current.n)seek(1)
 $('play').textContent='暫停'
 let previous=performance.now(),target=time
 function step(now){
  target+=(now-previous)/1000*Number($('speed').value)
  previous=now
  if(target>=current.n){seek(current.n);return}
  const index=Math.floor(target/50)
  if(tri.frames[index]!==frame){frame=tri.frames[index];time=frame.tick;render()}
  animation=requestAnimationFrame(step)
 }
 animation=requestAnimationFrame(step)
}
function status(message){
 $('status').hidden=!message
 $('status').textContent=message
}
async function loadRound(r,t,room,scroll=false){
 const local=++token
 pause()
 tri=null
 $('seed').value=r.seed
 status('正在讀取 '+r.seed+' 的回放…')
 $('field').setAttribute('aria-busy','true')
 try{
  const data=await read(r)
  if(local!==token)return
  tri=data;current=r
  $('zoom').innerHTML='<option value="-1">九房全景</option>'+tri.rooms.map((u,i)=>'<option value="'+i+'">'+u+'</option>').join('')
  $('download').href=r.file
  $('saved').textContent='只存在這個瀏覽器'
  $('note').value=''
  try{$('note').value=localStorage.getItem(key())||''}catch{$('saved').textContent='此瀏覽器無法儲存筆記'}
  timeline()
  $('content').hidden=false
  $('field').removeAttribute('aria-busy')
  status('')
  seek(t??r.firstShift??r.firstStop??r.renew??r.income??6000,room??-1,scroll)
 }catch(e){
  if(local!==token)return
  $('field').removeAttribute('aria-busy')
  $('content').hidden=true
  status('載入失敗。'+e.message+'，請重新整理。')
 }
}
async function route(){
 const hash=location.hash.slice(1)
 const [seed,t,room]=hash.split('/').map(Number)
 const r=rows.find(x=>x.seed===seed)
 const section=['results','method','field','pressure','spend','income','accounts','distance','compare','capital','repeat'].includes(hash)?hash:null
 if(section==='repeat'&&$('repeat'))$('repeat').open=true
 if(!r&&current&&section){pause();return}
 await loadRound(r||rows.find(x=>x.firstShift)||rows.find(x=>x.retaliation&&x.renew)||rows[0],t,room)
 if(section){history.replaceState(null,'','#'+section);$(section).scrollIntoView()}
}
$('play').onclick=play
$('time').oninput=e=>seek(Math.max(1,+e.target.value*50))
$('seed').onchange=e=>loadRound(rows.find(x=>x.seed===Number(e.target.value)),time)
$('zoom').onchange=()=>seek(time)
$('metric').onchange=()=>{if(tri)drawTrend()}
$('trend').onclick=e=>{
 if(!tri)return
 const box=e.currentTarget.getBoundingClientRect()
 seek(((e.clientX-box.left)*940/box.width-14)/912*current.n)
}
$('world').onclick=e=>{
 const rect=e.currentTarget.getBoundingClientRect()
 const room=$('zoom').value==='-1'?Math.floor((e.clientX-rect.left)*3/rect.width)+3*Math.floor((e.clientY-rect.top)*3/rect.height):-1
 seek(time,room)
}
$('copy').onclick=async()=>{
 if(!tri)return
 pause();share()
 try{await navigator.clipboard.writeText(location.href);$('copy').textContent='已複製'}catch{$('copy').textContent='請複製網址列的連結'}
 setTimeout(()=>$('copy').textContent='複製這一幕的連結',2500)
}
$('note').oninput=()=>{
 if(!tri)return
 try{localStorage.setItem(key(),$('note').value);$('saved').textContent='已儲存這張圖的筆記'}catch{$('saved').textContent='無法保存，請另行複製'}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(!b)return
 if(b.dataset.seed)loadRound(rows.find(x=>x.seed===+b.dataset.seed),Number(b.dataset.jump||20000),Number(b.dataset.focus??-1),true)
 else if(b.dataset.t||b.dataset.room)seek(b.dataset.t?+b.dataset.t:time,b.dataset.room===undefined?undefined:+b.dataset.room,!b.closest('#stops'))
})
async function init(){
 const response=await fetch('manifest.json',{cache:'no-cache'})
 if(!response.ok)throw Error('找不到成績')
 manifest=await response.json()
 rows=manifest.matches
 summary()
 window.addEventListener('hashchange',route)
 await route()
}
init().catch(e=>status('無法讀取戰術手記。'+e.message))
