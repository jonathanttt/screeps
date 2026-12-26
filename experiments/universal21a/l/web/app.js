'use strict'
const $=id=>document.getElementById(id)
const fmt=(n,d=1)=>n==null?'—':n.toLocaleString('en-US',{maximumFractionDigits:d})
const at=t=>'T'+fmt(t,0)
const signed=(n,d=1)=>(n>0?'+':'')+fmt(n,d)
const pct=n=>n==null?'—':n>=19.995&&n<20?'＜20%':signed(n,2)+'%'
const colors={'V18.C':'#ffc574','V21.A':'#78e8bf','V10':'#87baff'}
const roomName=i=>'W'+(3-i%3)+'N'+(3-Math.floor(i/3))
const index=(r,v='V21.A')=>r.players.findIndex(q=>q.version===v)
const order=r=>['V21.A','V10','V18.C'].map(v=>index(r,v))
const value=(s,l)=>s.upgrades+l.liquid+(l.creepValue+l.spawningValue+l.builtValue)/2
const score=(r,f=null)=>order(r).map(i=>value(f?f.scores[i]:r.players[i].stats,(f||r).ledger[i]))
function evaluate([a,b,c]){
 const goal=Math.max(Math.ceil(b*12/5)/2,c+.5)
 const change=b>0?(a-b)*100/b:null
 return {a,b,c,goal,change,third:a>c,vs:a*5>=b*6,pass:a>=goal,missing:Math.max(0,goal-a)}
}
const label=(r,i)=>['Block','V10','Counter'][order(r).indexOf(i)]
const option=(n,title)=>'<option value="'+n+'">'+title+'</option>'
const table=(head,rows)=>'<table><thead><tr>'+head.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const labels={raid:'攔截',escort:'護航',defend:'反制',survey:'偵察',wait:'等待'}
const shades={raid:'#ff927e',escort:'#7bd9dd',defend:'#f7c369',survey:'#89aeff',wait:'#596c7d'}
let rounds=[],batches=[],current,tri,frame,time=1,token=0,playId=0
const get=(batch,seed)=>rounds.find(r=>r.batch===Number(batch)&&r.seed===Number(seed))
const filtered=()=>batches.filter(b=>$('batch').value==='all'||b.batch===+$('batch').value)
const title=r=>'第 '+r.batch+' 批　·　地圖 '+r.seed
const target=m=>m.pass?'雙達標':'差 '+fmt(m.missing)
const snap=t=>t===1?1:Math.ceil(t/50)*50
const caseButton=(r,t,body)=>'<button data-match="'+rounds.indexOf(r)+'" data-t="'+snap(t)+'">'+body+'</button>'
function evidence(rows){
 const data=['Block','V10','Counter'].map((name,k)=>{
   const n=rows.length
   if(!n)return [name,...Array(10).fill('—')]
   const list=rows.map(r=>{
     const pos=order(r)[k],a=r.account.sides[pos],s=r.players[pos].stats,values=score(r)
     return [Number(values[k]>Math.max(...values.filter((_,j)=>j!==k))),Number(values[k]*5>=values[1]*6),
       values[k],s.upgrades,s.harvest-s.remoteHarvest,s.returned,a.raidCost+a.escortCost,a.raidCount,a.escortCount]
   })
   const sum=i=>list.reduce((t,x)=>t+x[i],0)
   const coverage=rows.reduce(([a,b],r)=>[a+(r.proximity?.[name]?.near||0),b+(r.proximity?.[name]?.outside||0)],[0,0])
   const rate=coverage[1]?fmt(100*coverage[0]/coverage[1])+'%':'—'
   return [name,sum(0)+' / '+n,k===1?'—':sum(1)+' / '+n,...[2,3,4,5,6].map(j=>fmt(sum(j)/n)),fmt(sum(7)),fmt(sum(8)),rate]
 })
 $('sides').innerHTML=table(['策略','第一名','領先 V10 ≥ 20%','平均總值','平均升級點','平均主採','平均回運','平均軍費','攔截兵合計','護衛合計','近身覆蓋率'],data)
 const actions=[],states=[]
 let raiders=0,guards=0,armed=0,engaged=0
 for(const r of rows){
   const [us,v10,enemy]=order(r),a=r.account.sides[enemy],d=r.counter,hit=r.account.combat[enemy]
   const first=r.counterOrders.find(o=>o.tag==='raid'||o.tag==='escort')
   raiders+=a.raidCount;guards+=a.escortCount
   armed+=Number(a.raidCount+a.escortCount>0)
   engaged+=Number(hit[us].strikes>0)
   const map=caseButton(r,first?.tick||r.n,r.batch+' / '+r.seed+' ↗')
   actions.push([map,fmt(a.raidCount),fmt(a.escortCount),fmt(a.raidCost+a.escortCost),first?at(first.tick):'—',
     hit[us].first?caseButton(r,hit[us].first,at(hit[us].first)):'—',fmt(hit[us].strikes),fmt(hit[v10].strikes),fmt(hit[us].hpLoss),fmt(hit[v10].hpLoss)])
   states.push([r.batch+' / '+r.seed,...['defend','escort','raid','survey','wait'].map(k=>fmt(d.modes[k]||0)),fmt(d.shots),fmt(d.protected),fmt(d.retasks),fmt(d.retreats)])
 }
 $('actions').textContent=rows.length?'已結算 '+rows.length+' 場，Counter 在 '+armed+' 場投入戰力、在 '+engaged+' 場命中 Block。累計孵化 '+fmt(raiders)+' 隻攔截兵、'+fmt(guards)+' 隻護衛。':'尚無已結算對局。'
 $('military').innerHTML=table(['批 / 地圖','攔截兵','護衛','軍費','首次出兵','首擊 Block','攻 Block','攻 V10','Block 扣血','V10 扣血'],actions)
 $('modes').innerHTML=table(['批 / 地圖','反制','護航','攔截','偵察','等待','射擊意圖','近身保護','改派','閃避'],states)
}
function matrix(){
 const schedule=filtered().flatMap(b=>b.seeds.map(seed=>({batch:b.batch,seed,r:get(b.batch,seed)})))
 const rows=schedule.map(x=>x.r).filter(Boolean)
 const results=rows.map(r=>evaluate(score(r)))
 const count=k=>results.filter(x=>x[k]).length
 const n=rows.length,pending=schedule.length-n
 const display=x=>n?x+' / '+n:'—'
 $('totals').innerHTML=[['已結算',n+' / '+schedule.length],['領先 V10 ≥ 20%',display(count('vs'))],['擊敗 Counter',display(count('third'))],['同時達標',display(count('pass'))]].map(([name,val],i)=>'<div><small>'+name+'</small><strong'+(i===3?' class="mint"':'')+'>'+val+'</strong></div>').join('')
 $('verdict').textContent='逐圖成績'+(pending?'　·　'+pending+' 場待測':'　·　'+n+' 場已結算')
 const sorted=results.map(m=>m.change).filter(Number.isFinite).sort((a,b)=>a-b)
 const mid=Math.floor(sorted.length/2)
 const median=sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2
 $('insight').textContent=sorted.length?'相對 V10 的領先幅度中位數 '+pct(median)+'，最低 '+pct(sorted[0])+'，最高 '+pct(sorted.at(-1))+'。'+(n===count('pass')&&!pending?'所選地圖皆達標。':''):'等待有效成績。'
 const items=schedule.map(item=>({...item,m:item.r?evaluate(score(item.r)):null}))
 if($('sort').value!=='original'){
   const key=({weak:m=>m.change,third:m=>m.a-m.c,gap:m=>-m.missing})[$('sort').value]
   items.sort((a,b)=>!a.m||!b.m?Number(!!b.m)-Number(!!a.m):key(a.m)-key(b.m))
 }
 const low=Math.min(0,...sorted),high=Math.max(25,...sorted)
 const pos=x=>100*(x-low)/(high-low)
 const grid=['<div class="maprow head"><span>批次 / 地圖</span><span class="trackLabel">領先幅度 · 20% 目標線</span><span>對 V10</span><span>對 Counter</span><span>雙達標</span></div>']
 const details=[]
 for(const {r,m,batch,seed} of items){
   const name='<span class="seed"><small>#'+batch+'</small>'+seed+'</span>'
   if(!r){grid.push('<div class="maprow wait">'+name+'<span>待測</span></div>');continue}
   const mood=m.vs?'mint':m.a>=m.b?'gold':'red'
   const left=Math.min(pos(0),pos(m.change)),w=Math.abs(pos(m.change)-pos(0))
   const rail='<span class="track"><span class="value '+mood+'" style="left:'+left+'%;width:'+w+'%"></span><i class="zero" style="left:'+pos(0)+'%"></i><i style="left:'+pos(20)+'%"></i></span>'
   const final=m.third?'勝 '+fmt(m.a-m.c):m.a===m.c?'平手':'負 '+fmt(m.c-m.a)
   grid.push('<button aria-current="'+(r===current)+'" data-match="'+rounds.indexOf(r)+'" data-t="20000" class="maprow">'+name+rail+
      '<strong class="'+mood+'">'+pct(m.change)+'</strong><span class="result '+(m.third?'mint':'red')+'">'+final+'</span><span class="chip'+(m.pass?' pass':'')+'">'+target(m)+'</span></button>')
   details.push([batch+' / '+seed,roomName(r.players[index(r)].room),fmt(m.a),fmt(m.b),fmt(m.c),fmt(m.goal),target(m)])
 }
 $('grid').innerHTML=grid.join('')
 $('scores').innerHTML=table(['批 / 地圖','主房','Block','V10','Counter','達標門檻','雙達標'],details)
 $('weights').innerHTML=table(['資產權重','最低領先幅度','最低那場','領先 V10 ≥ 20%','擊敗 Counter','雙達標'],[0,.25,.5,1].map(w=>{
    if(!rows.length)return [w,'—','—','—','—','—']
    const scores=rows.map(r=>({r,...evaluate(order(r).map(i=>{
      const l=r.ledger[i]
      return r.players[i].stats.upgrades+l.liquid+w*(l.creepValue+l.spawningValue+l.builtValue)
    }))})).sort((a,b)=>a.change-b.change)
    const worst=scores[0]
    return [w===.5?'0.5（固定）':w,pct(worst.change),worst.r.batch+' / '+worst.r.seed,display(scores.filter(m=>m.vs).length),display(scores.filter(m=>m.third).length),display(scores.filter(x=>x.third&&x.vs).length)]
 }))
 $('seed').innerHTML=rows.map(r=>option(rounds.indexOf(r),r.batch+' / '+r.seed)).join('')
 $('seed').value=rounds.indexOf(current)
 evidence(rows)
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
   const selected=frame.choice?.target===room
   if(all&&owner<0&&!selected&&!frame.creeps.some(c=>c[1]===i)){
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
   for(const [n,j,x,y,role,cargo,duty,tag] of frame.creeps){
     if(j!==i)continue
     dot(x,y,all?.68:.43,ink(n))
     if(cargo&&!all)dot(x,y,.18,'#fff8e3',ink(n),.02)
     if(role==='raider'||role==='intercept'&&tag!=='escort'||tag==='raid'){
       c.beginPath();c.arc(x,y,all?1.35:.75,0,Math.PI*2)
       c.strokeStyle='#ff786d';c.lineWidth=all?.52:.22;c.stroke()
     }
     if(role==='escort'||tag==='escort'||role==='recon'||tag==='truck'){
       const q=all?1.27:.71
       c.strokeStyle=role==='escort'||tag==='escort'?'#6de4ff':role==='recon'?'#ffd066':'#fff'
       c.lineWidth=all?.43:.21
       if(role==='recon'){
         c.beginPath();c.moveTo(x-q,y);c.lineTo(x+q,y);c.moveTo(x,y-q);c.lineTo(x,y+q);c.stroke()
       }else c.strokeRect(x-q,y-q,q*2,q*2)
     }
     if(duty){
       c.beginPath();c.arc(x,y,all?1.15:.69,0,Math.PI*2)
       c.strokeStyle=duty==='evacuate'?'#ffc574':'#d9aeff';c.lineWidth=all?.4:.18;c.stroke()
     }
   }
   if(selected){
     c.strokeStyle='#79e6bf';c.lineWidth=all?.52:.26;c.strokeRect(-.17,-.17,49.34,49.34)
   }
   if(all){
     const tag=owner>=0?room+' · '+(label(current,owner)):selected?room+' · 目標':room
     c.font='bold 2.8px system-ui';c.lineWidth=.6;c.strokeStyle='#08111d';c.strokeText(tag,1,2.75)
     c.fillStyle=selected?'#79e6bf':ink(owner);c.fillText(tag,1,2.75)
   }
 })
}
function metric(f,i,field){
 const s=f.scores[i],c=f.cost[i]
 if(field==='score')return value(s,f.ledger[i])
 if(field==='spawn')return c.spawn
 if(field==='arms')return (f.account.sides[i].raidCost||0)+(f.account.sides[i].escortCost||0)
 if(field==='home')return s.harvest-s.remoteHarvest
 return s[field]
}
function drawTrend(){
 const el=$('trend'),ctx=el.getContext('2d'),field=$('metric').value,w=el.width,h=el.height
 const frames=tri.frames
 const paths=order(current).map(i=>({color:ink(i),values:frames.map(f=>metric(f,i,field))}))
 if(field==='score')paths.push({color:'#d4b1ff',values:frames.map(f=>evaluate(score(current,f)).goal),dash:true})
 const peak=Math.max(1,...paths.flatMap(p=>p.values))
 const x=t=>14+(w-28)*t/current.n,y=v=>h-14-v*(h-48)/peak
 ctx.clearRect(0,0,w,h)
 ctx.lineWidth=2;ctx.strokeStyle='#344a60'
 for(const v of [0,.5,1]){ctx.beginPath();ctx.moveTo(14,y(peak*v));ctx.lineTo(w-14,y(peak*v));ctx.stroke()}
 for(const p of paths){
   ctx.strokeStyle=p.color;ctx.lineWidth=4;ctx.beginPath()
   ctx.setLineDash(p.dash?[13,8]:[])
   frames.forEach((f,n)=>ctx.lineTo(x(f.tick),y(p.values[n])))
   ctx.stroke()
 }
 ctx.setLineDash([])
 ctx.beginPath();ctx.moveTo(x(time),0);ctx.lineTo(x(time),h);ctx.strokeStyle='#ffffff99';ctx.lineWidth=3;ctx.stroke()
 ctx.font='26px system-ui';ctx.fillStyle='#bcd3e7';ctx.fillText(fmt(peak),16,27)
 $('legend').textContent=field==='score'?'紫色虛線為當刻最低達標值，最終依 T20,000 判定。點走勢跳轉。':'按玩家顏色顯示累計值。點走勢跳轉。'
}
const action=(t,title,room=-1)=>'<button data-t="'+t+'" data-room="'+room+'">'+title+'</button>'
function combat(){
 const past=tri.frames[Math.max(0,tri.frames.indexOf(frame)-10)]
 const recent=order(current).map(i=>{
   const miners=frame.creeps.filter(c=>c[0]===i&&c[1]!==current.players[i].room&&['m','rm'].includes(c[4])).length
   const harvested=frame.scores[i].remoteHarvest-past.scores[i].remoteHarvest
   return label(current,i)+' '+miners+' 隻／'+fmt(harvested)
 })
 $('field').textContent='當前外房礦工數／近 '+fmt(frame.tick-past.tick)+' tick 外採能源　'+recent.join('　·　')+'。受傷單位可能已無法工作，死亡數無法量出停工時間。'
 const impacts=[]
 for(const i of order(current))for(const j of order(current)){
   const hit=frame.account.combat[i][j]
   if(i===j||!hit.first)continue
   impacts.push([label(current,i)+' → '+label(current,j),action(hit.first,at(hit.first)),
     fmt(hit.strikes),fmt(hit.counters),fmt(hit.damage),fmt(hit.hpLoss),fmt(hit.deathEvents)])
 }
 $('hits').innerHTML=impacts.length?table(['攻擊方向','首次','攻擊數','其中反擊','事件傷害','扣血','死亡事件'],impacts):'<p class="note legend">此刻尚無交火紀錄。</p>'
}
function render(){
 const indexFrame=Math.floor(time/50)
 frame=tri.frames[indexFrame]||tri.frames.at(-1)
 const m=evaluate(score(current,frame))
 $('clock').textContent=at(time)+' / '+fmt(current.n)
 $('slider').value=time
 $('record').textContent='快照 '+at(frame.tick)+'　對 V10 '+pct(m.change)+'　對 Counter '+signed(m.a-m.c)+'　此刻門檻 '+fmt(m.goal)
 const items=order(current).map(i=>{
   const s=frame.scores[i]
   const cells=[['總值',value(s,frame.ledger[i])],['主採',s.harvest-s.remoteHarvest],['回運',s.returned],['升級',s.upgrades]]
   return '<div class="side"><div class="top"><b style="color:'+ink(i)+'">'+label(current,i)+'</b><small>'+tri.rooms[current.players[i].room]+'　RCL '+s.rcl+'　人口 '+s.alive+'</small></div><div class="numbers">'+
      cells.map(([a,b])=>'<div><small>'+a+'</small><strong>'+fmt(b)+'</strong></div>').join('')+'</div></div>'
 })
 $('ranking').innerHTML=items.join('')
 $('breakdown').textContent=at(frame.tick)+' 的收支與交戰'
 $('flows').innerHTML=table(['玩家','主採','外採','回運','孵化','建造','升級','攔截兵數','護衛數','作戰支出','受擊次數'],order(current).map(i=>{
   const s=frame.scores[i],c=frame.cost[i],a=frame.account.sides[i]
   return [label(current,i),...[s.harvest-s.remoteHarvest,s.remoteHarvest,s.returned,c.spawn,c.build,s.upgrades,a.raidCount,a.escortCount,metric(frame,i,'arms'),s.hitsTaken].map(n=>fmt(n))]
 }))
 combat();trace()
 drawMap()
 drawTrend()
}
function hash(){
 if(current&&tri)$('inspect').href='field.html#'+current.seed+'/'+time
 if(current&&tri)history.replaceState(null,'','#'+[current.batch,current.seed,time,$('zoom').value].join('/'))
}
function pause(){
 if(playId)cancelAnimationFrame(playId)
 playId=0
 $('play').textContent='播放'
}
function seek(t){
 if(!tri)return
 pause()
 time=Math.max(1,Math.min(current.n,Math.round(t)||1))
 render();hash()
}
function play(){
 if(!tri)return
 if(playId){seek(time);return}
 if(time>=current.n)time=1
 $('play').textContent='暫停'
 let stamp=performance.now(),start=time
 function step(now){
   const next=Math.min(current.n,Math.floor(start+(now-stamp)*Number($('speed').value)/1000))
   if(next>=current.n){seek(next);return}
   if(next!==time){
     const redrawn=Math.floor(next/50)!==Math.floor(time/50)
     time=next
     if(redrawn)render()
     else{$('slider').value=time;$('clock').textContent=at(time)+' / '+fmt(current.n)}
   }
   playId=requestAnimationFrame(step)
 }
 playId=requestAnimationFrame(step)
}
function trace(){
 const ctx=$('band').getContext('2d'),w=ctx.canvas.width,h=ctx.canvas.height
 ctx.clearRect(0,0,w,h)
 const x=t=>Math.floor(t*w/current.n)
 for(const [i,f] of tri.frames.entries()){
   ctx.fillStyle=shades[f.switchI.enemy?.mode]||'#344150'
   ctx.fillRect(x(f.tick),0,Math.max(1,x(tri.frames[i+1]?.tick||current.n)-x(f.tick)),h)
 }
 ctx.fillStyle='#101828';ctx.fillRect(x(time)-4,0,9,h)
 ctx.fillStyle='#fff';ctx.fillRect(x(time)-1,0,3,h)
 const s=frame.switchI.enemy
 $('modeAt').textContent=at(frame.tick)+'　·　派工需求 '+(labels[s?.mode]||'未記錄')
 $('observed').textContent=s?'關注礦區 '+(s.watch||'—')+'　優先派往 '+(s.priority||'—')+'　射擊意圖 '+fmt(s.shots)+'　近身護衛 '+fmt(s.protected)+'　改派 '+fmt(s.retasks)+'　閃避 '+fmt(s.retreats):'本次未記錄派工狀態。'
}
function marks(){
 const [us,v10,rival]=order(current),m=current.players[us].milestones||{}
 const point=(t,title,room)=>[t?snap(t):0,title,room]
 const tags=[[1,'開局'],point(m.remote,'外採'),point(m.firstReturn,'回運'),point(m.hit,'首次受擊'),
    point(m.rcl3,'RCL 3'),point(m.rcl4,'RCL 4'),[10000,'中場'],[current.n,'終局']]
 const fights=tri.frames.at(-1).account.combat
 for(const i of [us,rival]){
   for(const j of [us,v10,rival])if(j!==i)tags.push(point(fights[i][j].first,label(current,i)+' → '+label(current,j)))
   const source=i===us?current.orders:current.counterOrders
   for(const tag of ['raid','escort']){
     const purchase=source.find(o=>o.tag===tag)
     if(purchase)tags.push(point(purchase.tick,label(current,i)+(tag==='raid'?' 攔截':' 護航'),tri.rooms.indexOf(purchase.target)))
   }
 }
 const jobs={raid:'攔截',recon:'偵察',escort:'護航'}
 const orders=[...current.orders.map(o=>({...o,name:'Block'})),...current.counterOrders.map(o=>({...o,name:'Counter'}))].sort((a,b)=>a.tick-b.tick)
 $('orders').innerHTML=orders.length?table(['孵化時間','玩家','角色','能源','派往'],orders.map(o=>{
   const room=tri.rooms.indexOf(o.target)
   return [action(o.tick,at(o.tick),room),o.name,jobs[o.tag]||o.tag,fmt(o.cost),o.target||'—']
 })):'<p class="note legend">本場沒有特殊訂單。</p>'
 $('marks').innerHTML=tags.filter(([t])=>t).sort((a,b)=>a[0]-b[0]).map(([t,title,room])=>action(t,title+' '+at(t),room)).join('')
 $('samples').innerHTML=Object.entries(labels).map(([mode,name])=>{
   const f=tri.frames.find(f=>f.switchI.enemy?.mode===mode)
   if(!f)return ''
   return action(f.tick,'<span style="color:'+shades[mode]+'">■</span> '+name+' '+at(f.tick),tri.rooms.indexOf(f.switchI.enemy.priority))
 }).join('')
}
async function show(r,t=10000,focus=-1,scroll=false){
 const id=++token
 pause();current=r;tri=null
 matrix()
 $('title').textContent=title(r)
 $('record').textContent=''
 $('load').textContent='正在載入回放…'
 $('replay').hidden=false
 $('replay').setAttribute('aria-busy','true')
 if(scroll)$('replay').scrollIntoView()
 try{
   const scene=await read(r)
   if(id!==token)return
   tri=scene
   $('viewer').hidden=false
   $('load').textContent=''
   $('zoom').innerHTML=option(-1,'九宮格')+tri.rooms.map((name,i)=>option(i,name)).join('')
   $('zoom').value=tri.rooms[+focus]?focus:-1
   $('slider').max=r.n
   marks();seek(t)
 }catch(e){
   if(id!==token)return
   tri=null
   $('viewer').hidden=true
   $('load').textContent='無法播放。'+e.message
 }finally{
   if(id===token)$('replay').setAttribute('aria-busy','false')
 }
}
function route(){
 const [id,seed,t,focus]=location.hash.slice(1).split('/')
 const section=['matrix','evidence','combat','replay'].includes(id)
 if(current&&section)return
 const requested=get(id,seed)
 if(requested&&$('batch').value!=='all')$('batch').value=requested.batch
 const selected=requested||rounds[0]
 if(!selected){matrix();return}
 show(selected,requested?t:10000,requested?focus:-1,!!requested).then(()=>{
   if(section)$(id).scrollIntoView()
 })
}
async function init(){
 const response=await fetch('manifest.json')
 if(!response.ok)throw Error('成績清單暫時無法讀取')
 const data=await response.json()
 $('interruptions').innerHTML=table(['地圖','核對時間','Block 前 → 後','V10 前 → 後','Counter 前 → 後'],
   (data.restarts||[]).map(x=>[x.seed,at(x.tick),...x.interrupted.map((n,i)=>fmt(n)+' → '+fmt(x.resumed[i]))]))
 const known=new Set()
 rounds=data.rounds.filter(r=>r.n===20000&&r.file&&r.ledger&&r.players)
 batches=data.batches||[...new Set(rounds.map(r=>r.batch))].map(batch=>({batch,seeds:rounds.filter(r=>r.batch===batch).map(r=>r.seed)}))
 const schedule=new Set()
 for(const b of batches){
   if(!Number.isSafeInteger(b.batch)||b.batch<1||!Array.isArray(b.seeds))throw Error('無效批次')
   for(const seed of b.seeds){
     const key=b.batch+'/'+seed
     if(!Number.isSafeInteger(seed)||seed<1||schedule.has(key))throw Error('地圖編號無法核對')
     schedule.add(key)
   }
 }
 for(const r of rounds){
   const key=r.batch+'/'+r.seed
   if(known.has(key)||!schedule.has(key)||r.variant!=='Block'||r.pressureCase!=='counter'||
      order(r).includes(-1)||!score(r).every(Number.isFinite)||!r.counter||!Array.isArray(r.counterOrders))throw Error('成績資料無法核對')
   known.add(key)
 }
 $('batch').innerHTML=option('all','全部批次')+batches.map(b=>option(b.batch,'第 '+b.batch+' 批')).join('')
 $('sort').onchange=matrix
 $('batch').onchange=()=>{
   const active=filtered()
   const selected=rounds.find(r=>active.some(b=>b.batch===r.batch))
   if(selected){
     if(current&&active.some(b=>b.batch===current.batch)){matrix();return}
     show(selected)
   }else{
     pause();token++;current=tri=null
     $('replay').hidden=true
     history.replaceState(null,'','#matrix')
     matrix()
   }
 }
 $('seed').onchange=()=>show(rounds[+$('seed').value],time,+$('zoom').value)
 $('grid').onclick=$('military').onclick=e=>{
   const b=e.target.closest('button[data-match]')
   if(b)show(rounds[+b.dataset.match],+b.dataset.t,-1,true)
 }
 $('samples').onclick=$('marks').onclick=$('hits').onclick=$('orders').onclick=e=>{
   const b=e.target.closest('button[data-t]')
   if(!b||!tri)return
   if(+b.dataset.room>=0)$('zoom').value=b.dataset.room
   else if(b.closest('#hits,#orders'))$('zoom').value=-1
   seek(snap(+b.dataset.t))
   if(!b.closest('#samples'))$('replay').scrollIntoView()
 }
 $('band').onclick=e=>{if(tri)seek(current.n*e.offsetX/e.target.clientWidth)}
 $('play').onclick=play
 $('speed').onchange=()=>{if(playId){pause();play()}}
 $('slider').oninput=()=>seek(+$('slider').value)
 $('metric').onchange=$('zoom').onchange=()=>seek(time)
 $('trend').onclick=e=>{if(tri)seek(current.n*(e.offsetX/e.target.clientWidth*900-14)/872)}
 $('world').onclick=e=>{
    if(!tri)return
    $('zoom').value=$('zoom').value==='-1'?Math.floor(3*e.offsetX/e.target.clientWidth)+3*Math.floor(3*e.offsetY/e.target.clientHeight):-1
    seek(time)
 }
 $('share').onclick=async()=>{
   if(!tri)return
   seek(time)
   try{await navigator.clipboard.writeText(location.href);$('share').textContent='已複製'}
   catch{$('share').textContent='請複製網址'}
   setTimeout(()=>$('share').textContent='複製連結',1700)
 }
 document.addEventListener('keydown',e=>{
   if(!tri||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('select,input,textarea,[contenteditable]'))return
   if(e.code==='Space'&&!e.target.closest('a,button,summary')){e.preventDefault();if(!e.repeat)play()}
   if(['ArrowLeft','ArrowRight'].includes(e.key)){
     e.preventDefault()
     const step=e.shiftKey?500:50
     seek(e.key==='ArrowRight'?Math.floor(time/step)*step+step:Math.ceil(time/step)*step-step)
   }
 })
 window.addEventListener('hashchange',route)
 route()
}
init().catch(e=>{$('error').textContent=e.message;$('verdict').textContent='目前無法結算'})
