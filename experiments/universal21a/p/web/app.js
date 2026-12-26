'use strict'
const $=id=>document.getElementById(id)
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:2}):'—'
const at=t=>'T'+fmt(t)
const sign=n=>(n>0?'+':'')+fmt(n)
const pct=n=>n==null?'—':n>=19.995&&n<20?'＜20%':sign(n)+'%'
const mark=n=>'<b class="'+(n<0?'negative':'positive')+'">'+sign(n)+'</b>'
const escapeText=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const table=(head,rows)=>'<table><thead><tr>'+head.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const names=['V21.P','V10','Counter+'],hues=['n','v','c']
const colors={'V18.C':'#ffc574','V21.A':'#78e8bf','V10':'#87baff'}
const curves=['#017557','#285ca2','#bf6300']
const siteState={pause:'停損',active:'採運',seen:'已探',stale:'待複查',danger:'高風險',transit:'中繼',closed:'封閉'}
const reason={package:'組合調度',open:'開線',scale:'增車',replace:'接班',collect:'取貨',reserve:'預約',scout:'偵察',recover:'復產'}
const role={rm:'外礦工',rc:'運輸車',rv:'預約兵',scout:'偵察兵'}
const mode={defend:'防守',escort:'護航',raid:'攔截',survey:'偵察',wait:'等待'}
const stops={start:'開局',firstRoad:'外房通路',firstBigMiner:'大礦工',firstPackageEscort:'投資護航',firstSeen:'發現鄰房',open:'第一線',income:'首筆回款',renew:'再投資',growth:'第二線',clash:'首次交火',retaliation:'反擊訊號',firstStop:'首次停損',firstShift:'首次轉投',end:'終局'}
const value=(s,l)=>s.upgrades+l.liquid+(l.creepValue+l.spawningValue+l.builtValue)/2
const goal=(v,c)=>Math.max(Math.ceil(2.4*v)/2,c+.5)
const label=i=>names[current.roles.indexOf(i)]
const scores=f=>current.roles.map(i=>value(f.scores[i],f.ledger[i]))
const threshold=f=>{const [,b,c]=scores(f);return goal(b,c)}
let current,tri,frame,time=1,rows=[],token=0,animation=0,orders=[],manifest
const sample=t=>tri.frames[Math.min(tri.frames.length-1,Math.ceil((t<=1?0:t)/50))]
const key=()=>('screeps-p-note-'+current.seed)
function investmentTable(link,sum){
 const trigger=rows.filter(r=>r.reserveActions>0).length
 $('orderCount').textContent='共啟動 '+fmt(sum('pkgStarted'))+' 組，組內孵化共花 '+fmt(sum('pkgPaid'))
 $('allocation').textContent='共 '+trigger+' / '+rows.length+' 局成功預約。全場我方造出 '+fmt(sum('reservers'))+' 名預約兵、'+fmt(sum('bigMiners'))+' 名大礦工，另有 '+fmt(sum('extraTrucks'))+' 輛車在同線有車時投入。'
 $('allocation').textContent+=' 組合方案共下單 '+fmt(sum('pkgRoadSites'))+' 格道路，回放能定位 '+fmt(sum('pkgSitesObserved'))+' 格，後續有 '+fmt(sum('pkgRoadsObserved'))+' 格出現完工道路。主房原有的鋪路任務另計在我方全部實績。'
 const seed=r=>'<button data-seed="'+r.seed+'">'+r.seed+'</button>'
 $('capacity').innerHTML=table(['地圖 ↗','T8,000 容量','終局容量','達到 650','預約提案','派出預約兵','成功預約','5 WORK 礦工'],rows.map(r=>[
   seed(r),fmt(r.capacityAt8000),fmt(r.capacityFinal),link(r,r.first650),link(r,r.firstReserveBid),link(r,r.firstReserver),link(r,r.firstReserveAction),link(r,r.firstBigMiner)
 ]))
 $('projects').innerHTML=table(['地圖 ↗','首次估價','首次啟動','首次預約','啟動組數','組內孵化費','預約兵','大礦工','增車','道路下單','觀測完工','首次完工','護航下單'],rows.map(r=>[
  seed(r),link(r,r.firstPlan),link(r,r.firstPackage),link(r,r.firstReserveAction),fmt(r.pkgStarted),fmt(r.pkgPaid),
  fmt(r.pkgRv),fmt(r.pkgRm),fmt(r.pkgRc),fmt(r.pkgRoadSites),fmt(r.pkgRoadsObserved),link(r,r.firstRoadObserved),fmt(r.pkgEscortCount)
 ]))
 $('units').innerHTML=table(['地圖 ↗','預約兵','預約動作','大礦工','全部外車','其中增車','外房道路／費用','主房道路／費用','護航／費用'],rows.map(r=>[
  seed(r),fmt(r.reservers),fmt(r.reserveActions),fmt(r.bigMiners),fmt(r.trucks),fmt(r.extraTrucks),
  fmt(r.roads)+' ／ '+fmt(r.roadEnergy),fmt(r.homeRoads)+' ／ '+fmt(r.homeRoadEnergy),fmt(r.escorts)+' ／ '+fmt(r.escortCost)
 ]))
}
const planFields=[['rv','預約兵'],['rm','大礦工'],['rc','增車'],['road','道路'],['escort','護航']]
function bill(n){
 const p=n.package||{},x=p.plan,exec=n.executed||{},support=n.infra||{}
 const pack=(k)=>fmt(p[k]??0)
 const record=(k)=>fmt(exec[k]??0)
 const times=[['估價',current.firstPlan],['啟動',current.firstPackage],['預約',current.firstReserveAction]]
 $('planJump').innerHTML=times.filter(([,t])=>t).map(([name,t])=>'<button data-t="'+t+'">首次'+name+' ↗</button>').join('')+'<a href="#portfolio">派工與實績 ↓</a>'
 $('planTitle').textContent=x?'組合估價　'+x.room+' · '+at(x.at):'累計執行　'+at(time)
 $('planBill').innerHTML=x?[...planFields,['cost','估計總額'],['gain','預估淨增'],['horizon','有效 tick']].map(([k,title])=>{
  const value=k==='gain'?mark(x[k]):k==='horizon'&&!x[k]?'—':fmt(x[k])
  return '<div class="'+(k==='gain'?'net':k==='cost'?'total':'')+'">'+title+'<strong>'+value+'</strong></div>'
 }).join(''):[
  ['組內預約兵',pack('rv')],['組內大礦工',pack('rm')],['組內增車',pack('rc')],['工地下單',fmt(support.roadSites??0)],['護航下單',fmt(support.escortCount??0)],
  ['全部預約動作',record('reserveActions')],['外房完工',record('roads')],['預約 tick',pack('controlled')]
 ].map(([name,v],i)=>'<div class="'+(i>=5?'total':'')+'">'+name+'<strong>'+v+'</strong></div>').join('')
 let hint=x?(role[x.next]?'優先考慮'+role[x.next]+'。':'本次只評估道路或護航。')+'淨增已扣預估成本。每次派工後重新估價。':'本幀沒有優先方案。'
 $('planHint').textContent=hint+'　已啟動 '+pack('started')+' 組，組內孵化 '+pack('paid')+' 能源。'
 $('planAt').textContent='地圖 '+current.seed+' · '+at(time)
 $('execution').innerHTML=table(['項目','組合投資','我方全部'],[
  ['預約兵',pack('rv'),record('reservers')],['大礦工（5 WORK 以上）',pack('rm'),record('bigMiners')],
  ['運輸車',pack('rc'),'共 '+record('trucks')+'，其中增車 '+record('extraTrucks')],
  ['道路','下單 '+fmt(support.roadSites??0),'外房完工 '+record('roads')+' ／ '+record('roadEnergy')+' 能源'],
  ['護航',fmt(support.escortCount??0)+' ／ '+fmt(support.escortSpend??0)+' 能源',record('escorts')+' ／ '+record('escortCost')+' 能源'],
  ['預約觀測',pack('controlled')+' tick',record('reserveActions')+' 次操作']
 ])
}
function projectHistory(){
 if(!tri)return
 const kinds=$('eventKind').value,events=[]
 const add=(f,kind,label,desc,room)=>{
  if(kinds!=='all'&&kind!==kinds)return
  events.push('<button data-t="'+f.tick+'" data-room="'+tri.rooms.indexOf(room)+'" class="'+kind+'"><b>'+at(f.tick)+'</b>'+escapeText(label)+'<span>'+escapeText(desc)+'</span></button>')
 }
 let prev={},prevPlan='',reserve=false
 for(const f of tri.frames){
  const n=f.switchI.n,p=n.package||{},x=p.plan,e=n.executed||{},i=n.infra||{}
  const tag=x?[x.room,...planFields.filter(([k])=>x[k]>0).map(([k])=>k),x.next].join('|'):''
  if(tag&&tag!==prevPlan)add(f,'plan','估價 '+x.room+' · '+planFields.filter(([k])=>x[k]>0).map(([,v])=>v).join('、'),'預期淨增 '+sign(x.gain),x.room)
  prevPlan=tag
  const diff=(a,b,k)=>(a?.[k]||0)-(b?.[k]||0)
  if(diff(p,prev.package,'started')>0)add(f,'plan','組合啟動','已啟動 '+fmt(p.started)+' 組')
  const people=[['rv','預約兵'],['rm','大礦工'],['rc','車']].map(([k,name])=>[diff(p,prev.package,k),name]).filter(([amount])=>amount>0)
  if(people.length)add(f,'miner','組內孵化 '+people.map(([amount,name])=>name+' × '+amount).join('、'),fmt(diff(p,prev.package,'paid'))+' 能源')
  if(e.reserveActions&&!reserve){add(f,'miner','首次成功預約','累計 '+fmt(e.reserveActions)+' 次');reserve=true}
  if(diff(i,prev.infra,'roadSites')>0)add(f,'roads','下單鋪路 '+(i.lastRoad?.room||''),'累計 '+fmt(i.roadSites)+' 格',i.lastRoad?.room)
  if(diff(e,prev.executed,'roads')>0)add(f,'roads','外房道路完工','累計 '+fmt(e.roads)+' 格')
  if(diff(i,prev.infra,'escortCount')>0)add(f,'guard','下單護航 '+(i.lastEscort?.name||''),fmt(diff(i,prev.infra,'escortSpend'))+' 能源',i.lastEscort?.name)
  prev=n
 }
 $('investEvents').innerHTML=events.join('')||'這一局尚無符合篩選條件的組合紀錄。'
}
$('eventKind').onchange=()=>{projectHistory();if(frame)notebook()}
function summary(){
 const n=rows.length,pass=rows.filter(x=>x.passed).length,lead=rows.filter(x=>x.vsV10).length,beat=rows.filter(x=>x.beatsThird).length
 const best=rows.slice().sort((a,b)=>b.marginPct-a.marginPct)[0]
 const low=rows.slice().sort((a,b)=>a.marginPct-b.marginPct)[0]
 $('target').textContent='雙達標 '+pass+' / '+n+'　逐圖查看 ↓'
 $('intro').textContent='官方引擎 '+rows[0].engine+'　·　'+n+' / '+manifest.planned+' 張圖完成　·　'+lead+' 局領先 V10 至少 20%，'+beat+' 局勝過 Counter+。'
 $('summary').textContent='對 V10 的領先幅度從 '+pct(low.marginPct)+' 到 '+pct(best.marginPct)+'。'+(pass===manifest.planned?'每張圖都通過兩個門檻。':'還有 '+(n-pass)+' 張已完成的圖未通過兩個門檻。')
 $('limits').textContent='沿用 V21.O 的 '+manifest.planned+' 張圖，每張圖的地形、三方起點和兩個對手的程式都由雜湊及座次核對。本輪是已知地圖複測，沒有同圖換位，也沒有逐項關閉功能，因此無法把分差單獨歸因給某項功能。'
 const mean=k=>rows.reduce((sum,r)=>sum+r[k],0)/n
 const fields={Local:'主房採量',External:'外礦採量',Returned:'外礦淨回運',Spawn:'孵化總額',Military:'　其中攔截與護衛',Recon:'　其中軍事偵察',Construction:'主房建造支出',Repair:'主房維修支出',Deaths:'遭攻擊後死亡數',Upgrades:'升級點',Liquid:'期末持有能源',Units:'單位剩餘與孵化中價值',Built:'完工建築價值',Total:'經濟總值'}
 const balance=Object.entries(fields).map(([k,name])=>{
  const [a,b,c]=(k==='Total'?['candidate','v10','third']:['n','v10','counter'].map(q=>q+k)).map(mean)
  return [name,fmt(a),fmt(b),fmt(c),sign(a-b),sign(a-c)]
 })
 $('accountsTable').innerHTML=table(['項目','V21.P','V10','Counter+','P − V10','P − Counter+'],balance)
 const diff=k=>sign(mean('n'+k)-mean('v10'+k))
 $('reading').textContent='相較 V10，平均每場淨回運 '+diff('Returned')+'，主採 '+diff('Local')+'，孵化支出 '+diff('Spawn')+'，升級點 '+diff('Upgrades')+'。'
 $('board').innerHTML=table(['地圖 ↗','V21.P','V10','Counter+','對 V10','對 Counter+','已收回款','外礦差額','雙達標'],rows.map(r=>[
  '<button data-seed="'+r.seed+'">'+r.seed+'</button>',fmt(r.candidate),fmt(r.v10),fmt(r.third),'<b class="'+(r.vsV10?'positive':'negative')+'">'+pct(r.marginPct)+'</b>',mark(r.vsCounterPlus),
  fmt(r.back),mark(r.surplus),r.passed?'<b class="positive">通過</b>':'差 '+fmt(r.shortfall)]))
 $('pressureTable').innerHTML=table(['地圖','外房峰值','多線 tick','再投資','我方軍費','對手軍費','反制 tick','反制攻擊','我方戰損'],rows.map(r=>['<button data-seed="'+r.seed+'">'+r.seed+'</button>',fmt(r.peakActive),fmt(r.multiTicks),fmt(r.reinvest),fmt(r.nMilitary),fmt(r.counterMilitary),fmt(r.retaliationTicks),fmt(r.retaliationShots),fmt(r.nDeaths)]))
 const link=(r,t)=>t?'<button data-seed="'+r.seed+'" data-jump="'+t+'">'+at(t)+'</button>':'—'
 const sum=k=>rows.reduce((n,r)=>n+r[k],0)
 investmentTable(link,sum)
 const improvements=rows.filter(r=>r.scoreDelta>0).length
 const totalChange=100*sum('scoreDelta')/sum('baseScore')
 const cards=[
  [improvements+' / '+n+' 局總值提高','我方合計 '+pct(totalChange)+'，平均每場 '+sign(mean('scoreDelta'))+'。'],
  ['外礦差額 '+sign(mean('surplus')-mean('baseSurplus')),'每場回款 '+sign(mean('back')-mean('baseBack'))+'，外礦孵化 '+sign(mean('paid')-mean('basePaid'))+'。'],
  ['升級點 '+sign(mean('nUpgrades')-mean('baseUpgrades')),'每場孵化總額 '+sign(mean('nSpawn')-mean('baseSpawn'))+'，其中軍費 '+sign(mean('nMilitary')-mean('baseMilitary'))+'。']
 ]
 $('findings').innerHTML=cards.map(([top,msg])=>'<div><strong>'+top+'</strong><p>'+msg+'</p></div>').join('')
 $('cohorts').innerHTML=table(['P 的預約結果','局數','我方總值提高','合計總分差','合計回款差','合計外勤成本差','合計收支差'],[true,false].map(ok=>{
  const a=rows.filter(r=>!!r.reserveActions===ok)
  const delta=(k,b)=>mark(a.reduce((s,r)=>s+r[k]-r[b],0))
  return [ok?'成功預約':'未成功預約',a.length,a.filter(r=>r.scoreDelta>0).length,delta('candidate','baseScore'),delta('back','baseBack'),delta('paid','basePaid'),delta('surplus','baseSurplus')]
 }))
 $('pairs').innerHTML=table(['地圖 ↗','V21.O ↗','V21.P','我方總值變化','外礦差額變化','升級點變化','對 V10 領先幅度','雙達標'],rows.map(r=>[
   '<button data-seed="'+r.seed+'">'+r.seed+'</button>','<a href="../v21o/#'+r.seed+'/20000/-1" target="_blank" rel="noopener">'+fmt(r.baseScore)+'</a>',fmt(r.candidate),mark(r.scoreDelta),mark(r.surplus-r.baseSurplus),mark(r.nUpgrades-r.baseUpgrades),pct(r.baseMarginPct)+' → '+pct(r.marginPct),(r.basePassed?'是':'否')+' → '+(r.passed?'是':'否')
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
 $('where').textContent='中央房共投入 '+fmt(sum('centerPaid'))+'，回收 '+fmt(sum('centerBack'))+'。與 V21.O 相比，投入 '+sign(sum('centerPaid')-sum('baseCenterPaid'))+'，回款 '+sign(sum('centerBack')-sum('baseCenterBack'))+'。點下方地圖，在 T10,000 看中央房的車隊與敵情。'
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
 projectHistory()
 $('which').textContent='地圖 '+r.seed
 $('phase').innerHTML=table(['時間 ↗','V21.P','V10','Counter+','距門檻','淨回運','軍費','回款','外礦孵化'],r.points.map(p=>{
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
 bill(n)
 const net=n.back-n.paid
 $('standing').textContent=values[0]>=threshold(frame)?'目前雙達標':'離門檻還差 '+fmt(threshold(frame)-values[0])
 $('live').innerHTML=table(['玩家','RCL','總值','淨回運','軍費','戰損'],current.roles.map((i,k)=>[
   '<span class="'+hues[k]+'">'+names[k]+'</span>',frame.scores[i].rcl,fmt(values[k]),fmt(frame.scores[i].returned),fmt(metric(frame,i,'military')),fmt(frame.ledger[i].attackDeaths)]))
 $('wallet').innerHTML=[['已收回款',fmt(n.back)],['外礦孵化',fmt(n.paid)],['回款差額',mark(net)],['再投資',fmt(n.reinvest)]].map(([k,v])=>'<div>'+k+'<strong>'+v+'</strong></div>').join('')
 $('pace').textContent=age?'近 '+fmt(age)+' tick　回款 '+fmt((n.back-past.switchI.n.back)/age)+' / tick':'等待第一筆記錄'
 const base=current.baseCurve[time===1?0:time/50]
 $('difference').innerHTML='同圖同刻　V21.O '+fmt(base)+'　→　V21.P '+fmt(values[0])+'　'+mark(values[0]-base)
 $('previous').href='../v21o/#'+current.seed+'/'+time+'/'+$('zoom').value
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
  seek(t??r.firstPlan??r.firstPackage??r.firstShift??r.firstStop??r.renew??r.income??6000,room??-1,scroll)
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
 const section=['results','method','field','pressure','spend','income','accounts','distance','compare','capital','portfolio'].includes(hash)?hash:null
 if(!r&&current&&section){pause();return}
 await loadRound(r||rows.find(x=>x.firstPlan&&x.firstPackage)||rows.find(x=>x.firstPlan)||rows.find(x=>x.firstShift)||rows.find(x=>x.retaliation&&x.renew)||rows[0],t,room)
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
 else if(b.dataset.t||b.dataset.room)seek(b.dataset.t?+b.dataset.t:time,b.dataset.room===undefined?undefined:+b.dataset.room,!b.closest('#stops,#planJump'))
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
