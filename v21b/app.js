'use strict'
const $=id=>document.getElementById(id)
const num=n=>n==null?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:1})
const tick=t=>t?'T'+num(t):'—'
const opts=(k,s)=>'<option value="'+k+'">'+s+'</option>'
const table=(keys,rows)=>'<table><thead><tr>'+keys.map(k=>'<th scope="col">'+k+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(q=>'<td>'+q+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const groups={
 A:['自行偵察','V21.A 原版。自行偵察，RCL 2 且能源容量達 450 才評估外採。'],
 B:['賽前規劃','在原版開局加入賽前路線。可以事先知道地形和礦位，對手動向仍要進房才知道。'],
 C:['偵察＋積極','自行偵察，RCL 1 即可投資外採。積極開局也調整主房採運人力和孵化順序，允許與非戰鬥單位共採。'],
 D:['規劃＋積極','採用與 C 組相同的積極開局，另有程式在賽前算好的礦線。'],
 I:['偵察＋雙礦','在 C 組的自行偵察開局加入雙礦線。這組看過 826738 才設計，下方另列其餘三張圖。'],
 G:['即撤','沿用 C 組。V18.C 加派近戰攔截者，遇到武裝威脅就避讓。'],
 E:['看距離','沿用 C 組，同樣面對近戰攔截者。依接近方向、疲勞和攔截風險判斷撤退時機。'],
 H:['估撤離時間','在 E 組的距離判斷上，加入距離出口的步數、載重疲勞和追兵攔截時間。這組看過 826738 才設計。']
}
const colors={'V18.C':'#ffc574','V21.A':'#78e8bf','V10':'#87baff'}
const labels={economy:'日常經營',expand:'擴張外採',reserve:'保全儲備',sprint:'衝刺科技',emergency:'緊急應變',rebuild:'重建產線',recover:'降級復原'}
const riskNames={away:'距離拉開',watch:'觀察',hard:'保守避險',route:'路線受阻，撤離',closing:'對方逼近，撤離',near:'距離過近，撤離'}
const pressure=v=>['E','G','H'].includes(v)
const name=v=>v+'　'+groups[v][0]
const label=p=>p.version==='V21.A'?name(current.variant):p.version==='V18.C'&&pressure(current.variant)?'V18.C ＋近戰':p.version
const seat=p=>({3:'西',5:'東',1:'北'})[p.room]||p.room
const who=(r,v='V21.A')=>r.players.find(p=>p.version===v)
const ours=r=>who(r).stats, rival=r=>who(r,'V10').stats
const first=(r,k)=>!!who(r).milestones[k]&&who(r).milestones[k]<(who(r,'V10').milestones[k]||Infinity)
const win=(rs,k)=>rs.filter(r=>ours(r)[k]>rival(r)[k]).length
const avg=(rs,fn)=>rs.reduce((a,r)=>a+fn(r),0)/rs.length
const uniq=list=>[...new Set(list)]
const signed=x=>'<span class="'+(x>0?'mint':x<0?'loss':'')+'">'+(x>0?'+':'')+num(x)+'</span>'
let rounds,variants,current,tri,frame,time=1,token=0,playId=0
const sample=v=>rounds.filter(r=>r.variant===v)
const groupBtn=v=>'<button data-v="'+v+'" aria-pressed="'+(v===current.variant)+'">'+name(v)+'</button>'
const jump=(t,s)=>'<button data-jump="'+t+'">'+s+'</button>'
function showSplits(v,rs){
 const panel=$('splits')
 panel.hidden=pressure(v)||!rs.every(r=>r.splits?.length)
 if(panel.hidden){panel.innerHTML='';return}
 const rows=[]
 for(const t of [500,1000,1500,2000,3000]){
   const snapshots=rs.map(r=>{
     const scores=r.splits.find(x=>x.tick===t)?.scores
     if(!scores)return null
     return [scores[r.players.indexOf(who(r))],scores[r.players.indexOf(who(r,'V10'))]]
   })
   if(snapshots.some(x=>!x))continue
   const wins=k=>snapshots.filter(([a,b])=>a[k]>b[k]).length+' / '+rs.length
   const home=s=>s.harvest-s.remoteHarvest
   const diff=snapshots.reduce((total,[a,b])=>total+home(a)-home(b),0)
   rows.push([jump(t,tick(t)),wins('remoteHarvest'),wins('returned'),wins('upgrades'),signed(diff)])
 }
 panel.innerHTML='<h2>'+name(v)+'　領先有沒有守住？</h2>'+
  '<p>逐場對照同局 V10，統計到該時間為止三項累計值各有幾場領先。最後一欄是所有場次的主房採收量合計，扣除 V10 合計。點時間可跳回目前這張地圖。</p>'+
  '<div class="scroll">'+table(['時間','外採勝','回運勝','升級勝','主採總差額'],rows)+'</div>'
}
function summary(){
 const v=current.variant,rs=sample(v),maps=uniq(rs.map(r=>r.seed)),regular=rounds.filter(r=>'ABCD'.includes(r.variant))
 $('lead').textContent=uniq(regular.map(r=>r.seed)).length+' 張隨機地圖，'+regular.length+' 場三方主測。'+
   (sample('I').length?'另跑 '+sample('I').length+' 場雙礦線、':'另跑 ')+rounds.filter(r=>pressure(r.variant)).length+' 場近戰壓力測試。'+'每場由 V10、V18.C 和一組候選策略出賽。V10 一律使用程式賽前算好的礦線。'
 $('groups').innerHTML=variants.map(k=>(k===variants.find(pressure)?'<span>近戰測試</span>':'')+groupBtn(k)).join('')
 $('plan').textContent=groups[v][1]
 const cards=[['比 V10 先外採',rs.filter(r=>first(r,'remote')).length],['外採量勝過 V10',win(rs,'remoteHarvest')],['回運量勝過 V10',win(rs,'returned')],['升級點勝過 V10',win(rs,'upgrades')]]
 $('cards').innerHTML=cards.map(([title,n])=>'<div><small>'+title+'</small><strong>'+n+' / '+rs.length+'</strong> '+num(n*100/rs.length)+'%<div class="bar"><i style="width:'+n*100/rs.length+'%"></i></div></div>').join('')
 $('basis').textContent=v+' 組 · '+maps.length+' 張地圖 · 每場 '+num(current.n)+' tick。'+(pressure(v)?'這組有人為加入的近戰壓力，勝場只計同組。':'勝場只計同局嚴格領先，平手不計。')+' 下方可查所有組別。'
 showSplits(v,rs)
 const winRows=variants.filter(k=>!pressure(k)).map(k=>{
   const s=sample(k)
   return [groupBtn(k),s.length,s.filter(r=>first(r,'cross')).length,s.filter(r=>first(r,'remote')).length,...['remoteHarvest','returned','upgrades'].map(key=>win(s,key)),
     ...['remoteHarvest','returned','upgrades'].map(key=>num(avg(s,r=>ours(r)[key])))]
 })
 $('wins').innerHTML=table(['策略','場次','先跨房','先外採','外採勝','回運勝','升級勝','場均外採','場均回運','場均升級'],winRows)
 const contrasts=[['A','B','原版加情報'],['C','D','積極加情報'],['A','C','自行偵察轉積極'],['B','D','有情報轉積極'],['C','I','自行偵察轉雙礦線']]
 const rows=[]
 for(const [a,b,reason] of contrasts){
   const pairs=sample(b).map(r=>[r,sample(a).find(q=>q.seed===r.seed&&q.i===r.i&&q.n===r.n&&who(r).room===who(q).room)]).filter(pair=>pair[1])
   if(!pairs.length)continue
   const delta=fn=>signed(avg(pairs,([r,q])=>fn(ours(r))-fn(ours(q))))
   rows.push([a+' → '+b+'　'+reason,pairs.length,delta(s=>s.harvest-s.remoteHarvest),delta(s=>s.remoteHarvest),delta(s=>s.returned),delta(s=>s.upgrades)])
 }
 $('pairNote').textContent='相同積極開局下，預先規劃平均提早 11.1 tick 開採，12 場累計多回運 5,189 能源，升級只多 1 點。每列只配對地圖、起點與時長都相同的場次，顯示後者減前者的場均差額。積極開局同時改變採運、派工與共採規則。雙礦線也改變礦工身體和車隊配置。差額代表整組調整的效果。'
 $('diff').innerHTML=table(['條件變化','配對數','主採差','外採差','回運差','升級點差'],rows)
 extraTables()
 $('caseTitle').textContent=name(v)+'　逐場對照'
 $('games').innerHTML=table(['地圖 · 我方起點','我方首採','V10 首採','我方外採','V10 外採','我方升級','V10 升級','升級差',...(pressure(v)?['受擊','觀察 tick','距離撤離 tick','高風險 tick']:[])],rs.map(r=>{
   const s=ours(r),t=rival(r)
   return ['<button data-game="'+rounds.indexOf(r)+'" aria-pressed="'+(r===current)+'">'+r.seed+' · '+seat(who(r))+' ↗</button>',tick(who(r).milestones.remote),tick(who(r,'V10').milestones.remote),...[s.remoteHarvest,t.remoteHarvest,s.upgrades,t.upgrades].map(num),signed(s.upgrades-t.upgrades),...(pressure(v)?[s.hitsTaken,...(v!=='G'?[s.watch,s.retreat,s.hard]:['—','—','—'])]:[])]
 }))
}

function caseMatch(){
 return pressure(current.variant)&&current.seed===826738&&current.i===0
}
function exampleButtons(){
 return '<p class="note">826738 東側 · T900　對照近礦 (15,35) 的單位</p><div class="row">'+
   ['H','G','E'].filter(v=>sample(v).some(r=>r.seed===826738&&r.i===0)).map(v=>'<button data-example="'+v+'">'+name(v)+' ↗</button>').join('')+'</div>'
}
function highlight(c){
 const target=frame.creeps.find(u=>u[1]===5&&u[2]===15&&u[3]===35)
 const text=target?({rm:'外礦工',c:'搬運車',rc:'外採車',m:'本地礦工'})[target[4]]||'單位':'空位'
 c.save()
 c.strokeStyle='#ffda79';c.lineWidth=.15
 c.strokeRect(14.28,34.28,1.44,1.44)
 c.beginPath();c.moveTo(15.7,34.3);c.lineTo(20,30);c.stroke()
 c.fillStyle='#101820';c.fillRect(19.8,28,14.8,2.7)
 c.font='bold 1.4px system-ui';c.fillStyle='#ffda79';c.fillText('(15,35) '+text,20.2,29.9)
 c.restore()
}
function extraTables(){
 const additional=sample('I')
 if(additional.length){
   const rows=[]
   for(const v of ['C','I'])for(const dev of [true,false]){
      const rs=sample(v).filter(r=>(r.seed===826738)===dev)
      if(rs.length)rows.push([name(v),dev?'826738':'其餘地圖',rs.length,win(rs,'remoteHarvest'),win(rs,'returned'),win(rs,'upgrades'),num(avg(rs,r=>ours(r).upgrades))])
   }
   const totals=(v,vers)=>sample(v).reduce((n,r)=>n+who(r,vers).stats.upgrades,0)
   const effect=vers=>num(100*(totals('I',vers)/totals('C',vers)-1))+'%'
   const changes=sample('C').length===additional.length?'<p>把 C 的單礦線換成 I 的雙礦線，我方 12 場總升級點從 '+num(totals('C'))+' 到 '+num(totals('I'))+'（'+effect()+'），同場 V10 從 '+num(totals('C','V10'))+' 到 '+num(totals('I','V10'))+'（'+effect('V10')+'）。勝場增加的主要差異出現在對手的成績。共採、移動互相阻擋和撿拾地面能源的影響還沒有拆開量測。</p>':''
   $('extra').innerHTML='<h2>追加測試 · 自行偵察雙礦線</h2>'+changes+'<p>I 組是在看過 826738 的結果後設計。把開發圖與另外三張分開，檢查雙礦線能否在其他地形帶來收益。勝場均對照同局 V10。</p><div class="scroll">'+table(['策略','地圖','場次','外採勝','回運勝','升級勝','場均升級'],rows)+'</div>'
 }
 const pressureGroups=variants.filter(pressure)
 if(!pressureGroups.length)return
 const rows=[]
 for(const dev of [null,true,false])for(const k of pressureGroups){
   const s=sample(k).filter(r=>dev===null||(r.seed===826738)===dev)
   if(!s.length)continue
   const count=key=>s.filter(r=>ours(r)[key]>0).length
   const total=key=>s.reduce((n,r)=>n+ours(r)[key],0)
   rows.push([groupBtn(k),dev===null?'全部':dev?'826738':'其餘地圖',s.length,k==='G'?'—':count('retreat'),count('hitsTaken'),total('hitsTaken'),num(total('returned')),num(avg(s,r=>ours(r).upgrades))])
 }
 const example=['G','E','H'].map(v=>sample(v).find(r=>r.seed===826738&&r.i===0))
 const review=example.every(Boolean)?'<h3>826738 東側 · 人撤回來，經濟跟上了嗎？</h3>'+
  '<p>'+example.map(r=>r.variant+' 組'+(who(r).milestones.retreat?' T'+who(r).milestones.retreat+' 撤離，':'')+'受擊 '+ours(r).hitsTaken+' 次、升級 '+num(ours(r).upgrades)+' 點').join('。')+'。</p>'+
  '<p>H 組從 T750 到 T1,500 的 16 張快照，撤回的外礦工都在近礦 (15,35)。從 T900 起，三名本地礦工在每張快照都各帶至少 48 能源。對照 G 組相同位置，可以檢查搬運車是否難以接貨。仍需移開外礦工重跑，才能確認堵路是否造成升級落後。</p>'+exampleButtons():''
 $('distance').innerHTML='<h2>近戰壓力測試 · 何時撤離？</h2>'+
   '<p>三組都採用 C 的自行偵察開局，各跑 1,500 tick。V18.C 從 T500 起自付能源，嘗試孵化一隻 MOVE＋ATTACK。紅框標出攔截者。它進入中央房後先等 80 tick，只追中央房內最近的實驗組 WORK 或 CARRY 單位，沒有目標時停留。</p>'+
   '<p>G 遇武裝即撤。E 先觀察方向和距離。826738 東側的 E 組遭到攻擊後，追加 H 組估算離開房間需要多久。後三張圖另列，方便檢查效果是否延續。</p>'+
   '<div class="scroll">'+table(['策略','地圖','場次','距離撤離場次','受擊場次','總受擊','總回運','場均升級'],rows)+'</div>'+
   '<p class="note">受擊次數取引擎事件，未統計實際扣血量。若雙方沒有進入交戰距離，零受擊不足以證明撤離有效。距離撤離只計近距離、接近或攔截風險觸發，另有高風險回退。</p>'+review
}
const loaded=new Map()
async function read(meta){
 if(loaded.has(meta.file))return loaded.get(meta.file)
 const resp=await fetch(meta.file)
 if(!resp.ok)throw Error('HTTP '+resp.status)
 const buf=await resp.arrayBuffer()
 const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buf))].map(n=>n.toString(16).padStart(2,'0')).join('')
 if(digest!==meta.sha)throw Error('回放校驗失敗')
 const json=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
 if(loaded.size>4)loaded.delete(loaded.keys().next().value)
 loaded.set(meta.file,json)
 return json
}
const tiles=new Map()
function floor(t){
 if(tiles.has(t))return tiles.get(t)
 const el=document.createElement('canvas');el.width=el.height=800
 const c=el.getContext('2d')
 c.fillStyle='#192f3c';c.fillRect(0,0,800,800)
 for(let k=0;k<2500;k++){
   const v=Number(t[k])
   c.fillStyle=v&1?'#09131c':v&2?'#394933':'#1d3542'
   c.fillRect(k%50*16,Math.floor(k/50)*16,v&1?16:15,v&1?16:15)
 }
 if(tiles.size>=20)tiles.delete(tiles.keys().next().value)
 tiles.set(t,el)
 return el
}
const ink=i=>colors[current.players[i]?.version]||'#d4e0e8'
function drawMap(){
 const el=$('world'),c=el.getContext('2d'),w=el.width,focus=+$('zoom').value
 const all=focus===-1,unit=(all?w/3-5:w)/50
 el.style.cursor=all?'zoom-in':'zoom-out'
 c.resetTransform();c.clearRect(0,0,w,w)
 function dot(x,y,r,col,line='#0a1018',width=.1){
   c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=col;c.fill();c.lineWidth=width;c.strokeStyle=line;c.stroke()
 }
 tri.rooms.forEach((room,i)=>{
   if(!all&&i!==focus)return
   c.setTransform(unit,0,0,unit,all?i%3*w/3+2:0,all?Math.floor(i/3)*w/3+2:0)
   c.drawImage(floor(tri.terrain[i]),0,0,50,50)
   c.translate(.5,.5)
   const owner=current.players.findIndex(p=>p.room===i)
   if(all&&owner<0&&i!==4){
     c.fillStyle='#070d16a0';c.fillRect(-.5,-.5,50,50)
   }
   if(tri.controllers[i]){
     c.save();c.translate(...tri.controllers[i]);c.rotate(Math.PI/4);c.fillStyle='#d3aeff';c.fillRect(-.57,-.57,1.14,1.14);c.restore()
   }
   for(const [x,y] of tri.coords[i]){
     const gradient=c.createRadialGradient(x,y,.5,x,y,3)
     gradient.addColorStop(0,'#ffb52780');gradient.addColorStop(1,'#ffb52700')
     c.fillStyle=gradient;c.fillRect(x-3,y-3,6,6)
     c.fillStyle='#ffd066';c.fillRect(x-.54,y-.54,1.08,1.08)
   }
   for(const [j,x,y,k,n] of frame.structures){
     if(j!==i)continue
     if(k==='road'){c.fillStyle='#acb8bc';c.fillRect(x-.4,y-.4,.8,.8)}
     else if(k==='constructionSite'){c.strokeStyle=ink(n);c.lineWidth=.1;c.strokeRect(x-.4,y-.4,.8,.8)}
     else dot(x,y,.39,'#182130',ink(n))
   }
   if(owner>=0){
     const [x,y]=current.players[owner].spawn
     dot(x,y,1,'#0b1624',ink(owner),.25);dot(x,y,.52,ink(owner))
   }
   for(const [n,j,x,y,role,cargo] of frame.creeps){
     if(j!==i)continue
     dot(x,y,all?.68:.43,ink(n))
     if(cargo&&!all)dot(x,y,.18,'#fff8e3',ink(n),.02)
     if(role==='raider'){
       const d=all?1.38:.85
       c.strokeStyle='#ff6450';c.lineWidth=all?.52:.23;c.strokeRect(x-d,y-d,2*d,2*d)
     }
   }
   if(!all&&i===5&&caseMatch())highlight(c)
   if(all){
     const tag=owner>=0?room+' · '+(current.players[owner].version==='V21.A'?current.variant:current.players[owner].version):i===4?room+' · 中央':room
     c.font='bold 2.8px system-ui';c.lineWidth=.6;c.strokeStyle='#08111d';c.strokeText(tag,1,2.75)
     c.fillStyle=ink(owner);c.fillText(tag,1,2.75)
   }
 })
}
function trend(){
 const el=$('trend'),c=el.getContext('2d'),w=el.width,h=el.height,k=$('metric').value
 const frames=tri.frames,peak=Math.max(1,...frames.flatMap(f=>f.scores.map(s=>s[k])))
 const x=t=>13+(w-26)*t/current.n,y=v=>h-14-(h-36)*v/peak
 c.clearRect(0,0,w,h)
 c.lineWidth=2;c.strokeStyle='#2f4657'
 for(const t of [0,.5,1]){
   c.beginPath();c.moveTo(13,y(peak*t));c.lineTo(w-13,y(peak*t));c.stroke()
 }
 c.font='26px system-ui';c.fillStyle='#b8c9d6';c.fillText(num(peak),18,50)
 current.players.forEach((p,i)=>{
   c.strokeStyle=ink(i);c.lineWidth=4;c.beginPath()
   for(const f of frames)c.lineTo(x(f.tick),y(f.scores[i][k]))
   c.stroke()
 })
 c.strokeStyle='#fff9';c.lineWidth=2;c.beginPath();c.moveTo(x(time),0);c.lineTo(x(time),h);c.stroke()
}
function draw(){
 $('clock').textContent=tick(Math.floor(time))+' / '+num(current.n)
 $('slider').value=Math.floor(time)
 let lo=0,hi=tri.frames.length
 while(hi-lo>1){const m=(lo+hi)>>1;if(tri.frames[m].tick<=time)lo=m;else hi=m}
 frame=tri.frames[lo]
 drawMap();trend()
 const held=frame.holders?.[4]
 $('ranking').innerHTML='<div class="top"><small>快照 '+tick(frame.tick)+'</small><small>中央預約　'+(held>=0?label(current.players[held]):'無')+'</small></div>'+
  [who(current),who(current,'V10'),who(current,'V18.C')].map(p=>{
    const s=frame.scores[current.players.indexOf(p)]
    const field=frame.creeps.filter(c=>c[0]===current.players.indexOf(p)&&c[1]===4)
    const count=(a,b)=>field.filter(c=>c[4]===a||c[4]===b).length
    const numbers=[['升級點',s.upgrades],['主採',s.harvest-s.remoteHarvest],['外採',s.remoteHarvest],['回運',s.returned],['人口',s.alive]]
    return '<div class="side"><div class="top"><b style="color:'+colors[p.version]+'">'+label(p)+'</b><small>'+seat(p)+'　RCL '+s.rcl+'　'+(labels[s.mode]||'')+'</small></div>'+
     '<small>中房　礦工 '+count('m','rm')+'　運輸車 '+count('c','rc')+'　攜能 '+num(field.reduce((n,c)=>n+c[5],0))+'</small><div class="numbers">'+numbers.map(([k,v])=>'<div><small>'+k+'</small><strong>'+num(v)+'</strong></div>').join('')+'</div></div>'
  }).join('')
 const s=frame.scores[current.players.indexOf(who(current))]
 const risk=frame.risk
 const reason=risk&&risk.state!=='clear'?' · '+riskNames[risk.state]+(risk.range==null?'':'，距'+(risk.role==='rm'?'礦工':'運輸車')+' '+risk.range+' 格，依疲勞推估對手需等 '+num(risk.enemyDelay)+' tick 才能再移動'):''
 $('action').textContent=pressure(current.variant)?'紅框為近戰攔截者。'+current.variant+' 組累計受擊 '+s.hitsTaken+' 次。'+(current.variant!=='G'?'觀察 '+s.watch+'、距離撤離 '+s.retreat+'、高風險 '+s.hard+' tick'+reason:'採用即時避讓策略。'):''
}
function events(){
 const r=current,s=who(r).milestones,t=who(r,'V10').milestones
 const raider=tri.frames.find(f=>f.creeps.some(c=>c[4]==='raider'&&c[1]===4))
 const tags=[['近戰進場快照',raider?.tick],['我方跨房',s.cross],['我方外採',s.remote],['V10 外採',t.remote],['我方回運',s.firstReturn],['我方觀察',s.watch],['距離撤離',s.retreat],['高風險',s.hard],['我方受擊',s.hit]].filter(a=>a[1]).sort((a,b)=>a[1]-b[1])
 $('marks').innerHTML=jump(1,'開局')+tags.map(([k,v])=>jump(v,tick(v)+' '+k)).join('')+jump(r.n,'終局')
 const milestones=['cross','remote','firstReturn','rcl2','rcl3','reserve',...(pressure(r.variant)?['attack','hit']:[])]
 $('timing').innerHTML=table(['本場里程碑','首次跨房','首次外採','首次回運','RCL 2','RCL 3','首次預約',...(pressure(r.variant)?['首次攻擊','首次受擊']:[])],
 [who(r),who(r,'V10'),who(r,'V18.C')].map(p=>[label(p),...milestones.map(k=>p.milestones[k]?jump(p.milestones[k],tick(p.milestones[k])):'—')]))
 $('bump').innerHTML=table(['雙方接觸','首次同房','同房 tick','三格內 tick','同房外採 tick','同礦採收 tick'],r.pairs.map(p=>[label(r.players[p.a])+' × '+label(r.players[p.b]),tick(p.first),...[p.roomTicks,p.nearTicks,p.mineTicks,p.sameTicks].map(num)]))
}

function pause(){
 if(playId)cancelAnimationFrame(playId)
 playId=0
 $('play').textContent='播放'
}
function seek(t){
 if(!tri)return
 pause()
 time=Math.min(Math.max(Math.round(t)||1,1),current.n)
 draw()
 history.replaceState(null,'','#'+[current.variant,current.seed,current.i,time,$('zoom').value].join('/'))
}
function toggle(){
 if(!tri)return
 if(playId){seek(time);return}
 if(time>=current.n)time=1
 $('play').textContent='暫停'
 let last=performance.now()
 function step(now){
   if(now-last>35){
     time=Math.min(current.n,time+Number($('speed').value)*Math.min(250,now-last)/1000)
     last=now;draw()
   }
   if(time>=current.n)seek(time);else playId=requestAnimationFrame(step)
 }
 playId=requestAnimationFrame(step)
}
function fail(e){
 $('error').textContent='回放載入失敗，請重新整理或改用新版瀏覽器。'+e.message
}
async function open(v,seed,i,t=500,focus=-1){
 pause()
 const n=++token
 document.body.setAttribute('aria-busy','true')
 try{
   tri=null
   $('error').textContent=''
   $('replay').style.opacity='.55'
   if(!variants.includes(v))v=variants.includes('C')?'C':variants[0]
   const rs=sample(v)
   if(!rs.some(r=>r.seed===Number(seed)))seed=rs[0].seed
   const onMap=rs.filter(r=>r.seed===Number(seed))
   current=onMap.find(r=>r.i===Number(i))||onMap[0]
   $('seed').innerHTML=uniq(rs.map(r=>r.seed)).map(q=>opts(q,q)).join('')
   $('seed').value=current.seed
   $('round').innerHTML=onMap.map(q=>opts(q.i,seat(who(q))+' · 輪換 '+(q.i+1))).join('')
   $('round').value=current.i
   summary()
   const result=await read(current)
   if(token!==n)return
   tri=result
   $('zoom').innerHTML=opts(-1,'九宮格')+tri.rooms.map((name,i)=>opts(i,name+(i===4?' 中央':' '))).join('')
   $('zoom').value=tri.rooms[focus]?focus:-1
   $('slider').max=current.n
   $('bottleneck').hidden=!caseMatch()
   $('bottleneck').innerHTML=caseMatch()?exampleButtons():''
   events();seek(t)
 }catch(e){if(n===token)fail(e)}
 finally{if(n===token){document.body.setAttribute('aria-busy','false');$('replay').style.opacity='1'}}
}
function start(d){
 rounds=d.rounds.slice().sort((a,b)=>a.seed-b.seed||a.i-b.i)
 variants=Object.keys(groups).filter(v=>sample(v).length)
 $('downloads').innerHTML='<a href="results.csv">下載完整成績 CSV ↓</a>'
 $('seed').onchange=$('round').onchange=()=>open(current.variant,$('seed').value,$('round').value,time,$('zoom').value)
 $('zoom').onchange=$('metric').onchange=()=>seek(time)
 $('play').onclick=toggle
 $('slider').oninput=()=>seek($('slider').value)
 $('world').onclick=e=>{
   if(!tri)return
   $('zoom').value=$('zoom').value==='-1'?Math.floor(3*e.offsetX/e.target.clientWidth)+3*Math.floor(3*e.offsetY/e.target.clientHeight):-1
   seek(time)
 }
 $('trend').onclick=e=>seek((e.offsetX/e.target.clientWidth*900-13)/874*current.n)
 $('share').onclick=async()=>{
   if(!tri)return
   seek(time)
   try{await navigator.clipboard.writeText(location.href);$('share').textContent='已複製'}catch{$('share').textContent='請複製網址'}
   setTimeout(()=>$('share').textContent='複製連結',1800)
 }
 $('back').onclick=e=>{e.preventDefault();$('replay').scrollIntoView()}
 document.addEventListener('click',e=>{
   const b=e.target,k=b.dataset
   if(k.v){
     const goUp=b.closest('#results')
     open(k.v,current.seed,current.i,time,$('zoom').value)
     if(goUp)$('groups').scrollIntoView()
   }
   if(k.game){
     const r=rounds[Number(k.game)]
     open(r.variant,r.seed,r.i,time,$('zoom').value)
     $('replay').scrollIntoView()
   }
   if(k.example){open(k.example,826738,0,900,5);$('replay').scrollIntoView()}
   if(k.jump&&tri){
     seek((tri.frames.find(f=>f.tick>=Number(k.jump))||tri.frames.at(-1)).tick)
     if(b.closest('table'))$('replay').scrollIntoView()
   }
 })
 const load=()=>open(...location.hash.slice(1).split('/'))
 window.addEventListener('hashchange',load)
 load()
}
fetch('manifest.json').then(r=>r.json()).then(start).catch(fail)
