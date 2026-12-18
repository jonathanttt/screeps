'use strict'
const $=id=>document.getElementById(id), fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US'):'—'
const cutoff=30000,blindVersions=['v13','v13range'],versionNames=['原版','依路程']
const isBlind=g=>g.v13?.blind===true
const canReplay=g=>g.v13?.path&&g.v13range?.path
const recorded=(t,entry)=>Number.isSafeInteger(t)&&t>0&&t<=entry.end
const passes=(t,entry)=>recorded(t,entry)&&t<cutoff
const missing=entry=>entry?.status==='limit'?'逾時':entry?.status==='stopped'?'中止':entry?.status==='complete'?'未達':'未完成'
const endText=r=>r.info.status==='limit'?'到達上限':r.info.status==='stopped'?'中止':r.players.every((_,i)=>finish(r,i))?'結束':'未完成'
function finish(r,i){
 const t=r.info.blind?r.info.summary?.[i]?.rcl5:r.players[i].milestones?.rcl5
 return recorded(t,r)?t:null
}
const road=getComputedStyle(document.documentElement).getPropertyValue('--road').trim()
const sides=['西北','東南'], colors=['--west','--east'].map(k=>getComputedStyle(document.documentElement).getPropertyValue(k).trim())
let manifest={},pair=[],times=[],cursor=1,views=[],playing=false,stamp=0,request=0,raf=0
const view=()=>views[+$('view').value]||{room:-1}
function pause(){playing=false;cancelAnimationFrame(raf);$('play').textContent='▶ 播放'}
function seek(t){cursor=Math.max(1,Math.min(t,times.at(-1)));render()}
async function unpack(info){
 const res=await fetch(info.path)
 if(!res.ok)throw Error(info.path+' HTTP '+res.status)
 const r=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).json()
 if(r.end!==r.frames.at(-1).tick||info.end&&+info.end!==r.end)throw Error('回放不完整')
 r.title=info.label
 r.info=info
 r.sites=(r.sites||[]).filter(Boolean)
 if(!r.sites.some(s=>s.kind==='hub'))(r.hubs||[]).forEach((hs,i)=>hs?.forEach(h=>{
   if(h)r.sites.push({...h,room:i?8:0,kind:'hub',side:i})
 }))
 return r
}
function createViews(){
 const r=pair[0]
 views=[{room:-1,label:'九房全圖'}]
 for(const kind of ['gate','hub']){
   const seen=new Set()
   for(const race of [...pair].reverse())for(const s of race.sites){
     if(s.kind!==kind)continue
     const k=[s.room,s.x,s.y].join(',')
     if(seen.has(k))continue
     seen.add(k)
     views.push({...s,label:sides[s.side??(s.room===8?1:0)]+(kind==='gate'?'窄口':'中繼站')+' ('+s.x+','+s.y+')'})
   }
 }
 for(const room of [...new Set([8,0,...pair.flatMap(o=>o.players.map(p=>p.target))])]){
   r.coords[room].forEach(([x,y],idx)=>views.push({room,x,y,kind:'mine',idx,label:r.rooms[room]+' 礦口 '+(idx+1)+' ('+x+','+y+')'}))
 }
 r.rooms.forEach((label,room)=>views.push({room,label}))
 $('view').replaceChildren(...views.map((v,i)=>new Option(v.label,i)))
}
function addPanel(r){
 const a=document.createElement('article')
 a.className='lab-panel'
 a.innerHTML='<div class="row space"><h2></h2><span class="stat"></span></div><small class="staff" hidden></small><canvas class="map" width="900" height="900"></canvas><table><thead><tr><th>起點</th><th>RCL</th><th>累計升級</th><th>累計回運</th><th>在場人數</th><th>近回運</th><th>近升級</th><th>生成費</th></tr></thead><tbody></tbody></table><div class="row"><small class="metric">每 500 tick 升級</small><canvas class="spark" width="680" height="66"></canvas></div><div class="info"></div>'
 a.querySelector('h2').textContent=r.title
 const c=a.querySelector('.map'),spark=a.querySelector('.spark')
 c.setAttribute('aria-label',r.title+' 物流地圖')
 spark.onclick=e=>{pause();seek(e.offsetX/spark.clientWidth*times.at(-1))}
 c.onclick=e=>{
  const room=Math.min(2,Math.floor(e.offsetX*3/c.clientWidth))+3*Math.min(2,Math.floor(e.offsetY*3/c.clientHeight))
  $('view').value=view().room<0?views.findIndex(v=>v.room===room&&!v.kind):0
  render()
 }
 const samples=r.frames.filter(f=>!(f.tick%500))
 r.series={}
 for(const key of ['upgrades','spent','returned','home'])r.series[key]=samples.map((f,i)=>f.scores.map((s,j)=>{
   const inc=k=>s[k]-(samples[i-1]?.scores[j][k]||0)
   return key==='home'?inc('harvested')-inc('remoteHarvest'):inc(key)
 }))
 r.points=samples.map((f,i)=>f.scores.map((s,j)=>s.upgrades-(samples[i-1]?.scores[j].upgrades||0)))
 r.bg=document.createElement('canvas');r.bg.width=r.bg.height=900
 const ctx=r.bg.getContext('2d')
 r.terrain.forEach((s,j)=>{
  const X=j%3*300,Y=Math.floor(j/3)*300
  for(let i=0;i<2500;i++){ctx.fillStyle=['#172937','#08121a','#274437'][s[i]];ctx.fillRect(X+i%50*6,Y+Math.floor(i/50)*6,6,6)}
  ctx.strokeStyle='#617689';ctx.lineWidth=2;ctx.strokeRect(X,Y,300,300)
 })
 r.el=a;$('maps').append(a)
}
function summary(){
 $('result').replaceChildren()
 for(let i=0;i<2;i++){
  const [a,b]=pair.map(r=>finish(r,i))
  const box=document.createElement('div');box.className='score '+(i?'east':'west')
  const delta=a&&b?(a===b?'同時抵達':(a>b?'節省 ':'多花 ')+fmt(Math.abs(a-b))+' tick'):'未能比較'
  box.innerHTML='<b>'+sides[i]+' RCL 5</b><small>'+(a?fmt(a):missing(pair[0].info))+' → '+(b?fmt(b):missing(pair[1].info))+'</small><strong>'+delta+'</strong>'
  $('result').append(box)
 }
}
async function load(keep=false,jump=null){
 pause()
 const id=++request,seed=$('seed').value,info=manifest[seed],l=$('left').value,r=$('right').value
 history.replaceState(null,'','#'+[seed,l,r].join('/')+(jump?'/'+jump:''))
 $('example').hidden=seed!=='824608'||!isBlind(info)
 if(isBlind(info)&&$('routes').querySelector('[aria-pressed=true]').dataset.kind!==routeKind(info))filterRoutes('all')
 for(const row of $('blindRows').rows)row.classList.toggle('selected',row.dataset.seed===seed)
 const prev=cursor,prevView=view()
 $('controls').inert=true;$('note').textContent='載入回放…'
 for(const k of ['maps','result','jumps','delta'])$(k).replaceChildren()
 pair=[]
 try{
  const next=await Promise.all([l,r].map(k=>unpack({label:k,...info[k],blind:isBlind(info)})))
  if(id!==request)return
  pair=next
  times=[...new Set(pair.flatMap(o=>o.frames.map(f=>f.tick)))].sort((a,b)=>a-b)
  $('slider').max=times.at(-1)
  createViews()
  if(keep)$('view').value=Math.max(0,views.findIndex(v=>v.label===prevView.label))
  pair.forEach(addPanel);summary()
  const first=Math.min(...pair.flatMap(o=>o.players.map((_,i)=>finish(o,i)||Infinity)))
  const jumps=[['開局',1],['T5,500',5500],['T15,000',15000],['T25,000',25000],['T30,000',cutoff],['首次 RCL 5',first],['結算',times.at(-1)]]
  for(const [j,race] of pair.entries())for(const [i,player] of race.players.entries()){
    for(const d of player.downgrades||[])jumps.push([(j?'右':'左')+'側'+sides[i]+'降級 T'+fmt(d.tick),d.tick])
  }
  for(const [label,t] of jumps){
    if(t>times.at(-1))continue
    const b=document.createElement('button')
    b.textContent=label;b.onclick=()=>{pause();seek(t)};$('jumps').append(b)
  }
  for(const [kind,label] of [['gate','看窄口'],['hub','看中繼站'],['mine','看礦口']]){
    const k=views.findIndex(v=>v.kind===kind)
    if(k<0)continue
    const b=document.createElement('button')
    b.textContent=label;b.className=kind==='mine'?'gold':kind
    b.onclick=()=>{$('view').value=k;$('rate').value=150;$('layer').value='all';render()}
    $('jumps').append(b)
  }
  $('controls').inert=false;$('note').textContent=''
  seek(jump??(keep?prev:Math.min(15000,times.at(-1))))
  if(jump)$('result').scrollIntoView({block:'start'})
 }catch(e){if(request===id)$('note').textContent='無法載入回放。'+e.message}
}
function draw(r,f){
 const c=r.el.querySelector('.map'),g=c.getContext('2d'),{room:z,x:cx,y:cy,kind,idx}=view(),layer=$('layer').value
 const edge=kind?15:z>=0?50:150,scale=900/edge,tile=n=>(n+.5)*scale
 const start=n=>kind?Math.max(0,Math.min(50-edge,n-7)):0
 const ox=(z<0?0:z%3*50)+start(cx),oy=(z<0?0:Math.floor(z/3)*50)+start(cy)
 g.imageSmoothingEnabled=false
 g.drawImage(r.bg,ox*6,oy*6,edge*6,edge*6,0,0,900,900)
 c.style.cursor=z<0?'zoom-in':'zoom-out'
 const recent=layer==='heat'?r.frames.filter(k=>!(k.tick%50)&&k.tick>f.tick-500&&k.tick<=f.tick):[]
 const label=(s,x,y,color,size=20)=>{
  g.font='bold '+size+'px monospace';g.textAlign='center'
  const w=g.measureText(s).width+12
  g.fillStyle='#06121ae6';g.fillRect(x-w/2,y-size,w,size+7)
  g.fillStyle=color;g.fillText(s,x,y)
 }
 f.rooms.forEach((room,j)=>{
  if(z>=0&&j!==z)return
  g.save();g.translate((j%3*50-ox)*scale,(Math.floor(j/3)*50-oy)*scale)
  for(const [x,y,t] of room.structures)if(t==='road'){g.fillStyle=road;g.fillRect(x*scale,y*scale,scale,scale)}
  if(layer!=='heat')for(const [x,y,u,v,i] of room.trails){
    g.strokeStyle=colors[i]+'88';g.lineWidth=Math.max(2.8,scale*.24)
    g.beginPath();g.moveTo(tile(x),tile(y));g.lineTo(tile(u),tile(v));g.stroke()
  }
  function diamond(x,y,col,size,fill){
    g.save();g.translate(tile(x),tile(y));g.rotate(Math.PI/4);g.lineWidth=3
    g.strokeStyle=g.fillStyle=col;g[fill?'fillRect':'strokeRect'](-size,-size,2*size,2*size);g.restore()
  }
  for(const [k,[x,y]] of r.coords[j].entries()){
    diamond(x,y,'#f5d76c',Math.max(5,scale*.36),true)
    if(z>=0&&!kind)label(String(room.sources[k]),Math.max(45,Math.min(855,tile(x))),tile(y)+(y<3?38:-17),'#f5d76c',19)
  }
  for(const [x,y,n] of room.piles||[]){
    const d=Math.max(4,scale*.26)
    g.strokeStyle='#ffe287';g.lineWidth=3
    g.strokeRect(tile(x)-d,tile(y)-d,2*d,2*d)
    if(kind)label('地 '+n,tile(x),tile(y)-scale*.4,'#ffe287',17)
  }
  const [a,b]=r.controllers[j]
  g.strokeStyle=colors[room.holder]||'#dae4ef';g.lineWidth=3
  const size=Math.max(6,scale*.42)
  g.strokeRect(tile(a)-size,tile(b)-size,2*size,2*size)
  for(const [i,p] of r.players.entries())if(p.room===j){
    g.strokeStyle=colors[i];g.lineWidth=4
    const side=Math.max(9,scale*.58)
    g.strokeRect(tile(p.spawn[0])-side,tile(p.spawn[1])-side,2*side,2*side)
  }
  for(const s of r.sites)if(s.room===j){
    if(s.kind==='gate')diamond(s.x,s.y,'#69c6ff',Math.max(10,scale*.82),false)
    if(s.kind==='hub'){
      g.strokeStyle='#c8a0ff';g.setLineDash([8,5]);g.lineWidth=3
      g.beginPath();g.arc(tile(s.x),tile(s.y),scale*4.3,0,7);g.stroke();g.setLineDash([])
      g.beginPath();g.arc(tile(s.x),tile(s.y),Math.max(7,scale*.65),0,7);g.stroke()
    }
  }
  function circle(x,y,rad,col,empty){
    g.beginPath();g.arc(tile(x),tile(y),rad,0,7);g.fillStyle=empty?'#0d1924':col;g.fill()
    g.strokeStyle=empty?col:'#07151e';g.lineWidth=empty?2.5:1;g.stroke()
  }
  if(layer==='heat'){
    const density=new Map()
    for(const k of recent)for(const [t,x,y] of k.rooms[j].dots)if(t===1||t===4){
      const key=x+50*y;density.set(key,(density.get(key)||0)+1)
    }
    for(const [key,n] of density)circle(key%50,Math.floor(key/50),Math.max(4,scale*.18)+Math.min(8,n),n>4?'#ff6456':n>1?'#ffc456':'#78aedd',false)
  }else for(const [t,x,y,energy,i] of room.dots){
    const miner=t===2||t===5,car=t===1||t===4
    if(!car&&!miner&&layer==='fleet')continue
    const col=colors[i],rad=Math.max(t===1?5.5:3.3,scale*.39)
    if(kind&&(car||miner)){
      g.fillStyle=col;g.fillRect(tile(x)-28,tile(y)-28,56,56)
      g.textAlign='center';g.fillStyle='#071620';g.font='bold 20px system-ui'
      g.fillText(miner?'礦':'車',tile(x),tile(y)-4);g.font='bold 23px monospace';g.fillText(energy,tile(x),tile(y)+21)
    }else if(miner){
      const w=Math.max(5,rad)
      g.beginPath();g.moveTo(tile(x),tile(y)-w);g.lineTo(tile(x)+w,tile(y)+w);g.lineTo(tile(x)-w,tile(y)+w);g.fillStyle=col;g.fill()
    }else circle(x,y,rad,col,car&&!energy)
  }
  if(!kind)label(r.rooms[j]+(colors[room.holder]?' '+(room.holder?'SE':'NW')+' '+room.reservation:''),colors[room.holder]?92:44,24,colors[room.holder]||'#bccddf',19)
  g.restore()
 })
 if(kind){
  const active=r.sites.some(s=>s.kind===kind&&s.room===z&&s.x===cx&&s.y===cy)
  const caption=kind==='mine'?'礦量 '+fmt(f.rooms[z].sources[idx]):active?(kind==='gate'?'窄口':'中繼站'):'此處未設站點'
  label(caption,450,40,'#f5d76c',28)
 }
}
function render(){
 if(!pair.length)return
 $('slider').value=cursor;$('clock').textContent='T '+fmt(Math.floor(cursor))+' / '+fmt(times.at(-1))
 $('hint').textContent=$('layer').value==='heat'?'出現次數　藍 1　黃 2–4　紅 5 以上':view().kind?'數字為攜帶能源，礦為礦工，車為搬運車':'點房間同步放大'
 for(const r of pair){
   r.points=r.series[$('metric').value]
   r.el.querySelector('.metric').textContent='每 500 tick '+$('metric').selectedOptions[0].textContent
 }
 const high=Math.max(1,...pair.flatMap(o=>o.points.flat()))
 const current=pair.map(r=>{
  const f=r.frames.findLast(k=>k.tick<=cursor)||r.frames[0]
  const old=r.frames.findLast(k=>k.tick<=f.tick-500)
  draw(r,f)
  const g=r.el.querySelector('.spark').getContext('2d'),X=t=>t/times.at(-1)*678
  g.clearRect(0,0,680,66)
  for(let i=0;i<2;i++){
    g.beginPath();g.strokeStyle=colors[i];g.lineWidth=2.5
    r.points.forEach((p,k)=>{const y=62-p[i]*57/high;g.lineTo(X(k*500),y);g.lineTo(X((k+1)*500),y)})
    g.stroke()
  }
  g.fillStyle='white';g.fillRect(X(cursor),0,2,66)
  r.el.querySelector('.stat').textContent='T '+fmt(f.tick)+(cursor>=r.end?' · '+endText(r):'')
  const staff=r.el.querySelector('.staff')
  staff.hidden=!r.info.blind
  if(r.info.blind){
    const n=[0,0]
    for(const room of f.rooms)for(const d of room.dots)if(d[0]===3)n[d[4]]++
    staff.innerHTML='在場升級工 <span class="west">西北 '+n[0]+'</span><span class="east">東南 '+n[1]+'</span>'
  }
  if(r.info.blind)for(const [i,s] of f.scores.entries())if(s.downgradeLoss){
    const note=document.createElement('span')
    note.textContent=sides[i]+'降級累扣 '+fmt(s.downgradeLoss)
    staff.append(note)
  }
  r.el.querySelector('tbody').innerHTML=f.scores.map((s,i)=>{
    const inc=k=>s[k]-(old?.scores[i][k]||0)
    return '<tr class="'+(i?'east':'west')+'"><td>'+sides[i]+'</td>'+[s.rcl,s.upgrades,s.returned,s.alive,inc('returned'),inc('upgrades'),inc('spent')].map(n=>'<td>'+fmt(n)+'</td>').join('')+'</tr>'
  }).join('')
  r.el.querySelector('.info').innerHTML='<b>最後紀錄 · T'+fmt(r.end)+' '+endText(r)+'</b><br>'+r.players.map((p,i)=>{
    const log=r.logistics?.[i],val=k=>log?.[k]==null?'—':fmt(log[k])
    return '<span class="'+(i?'east':'west')+'">'+sides[i]+'</span>　RCL 5 '+(finish(r,i)?'T'+fmt(finish(r,i)):missing(r.info))+(log?'　礦口裝載 '+val('dockLoads')+'　流場移動 '+val('flowMoves')+(log.scaledSpawns!=null?'　高階孵化 '+val('scaledSpawns')+'　直充能源 '+val('extCharged'):''):'')
  }).join('<br>')
  return f
 })
 $('delta').textContent=current[0].tick===current[1].tick?'實驗組累計升級差　'+sides.map((name,i)=>{const n=current[1].scores[i].upgrades-current[0].scores[i].upgrades;return name+' '+(n>0?'+':'')+fmt(n)+'　｜　累計回運差 '+(current[1].scores[i].returned-current[0].scores[i].returned>=0?'+':'')+fmt(current[1].scores[i].returned-current[0].scores[i].returned)}).join('　　'):'兩版的快照時間不同，請比較各圖上方的 tick。'
}
function step(dir){
 if(!pair.length)return
 pause();seek(dir>0?times.find(t=>t>cursor)||times.at(-1):times.findLast(t=>t<cursor)||1)
}
function frame(now){
 if(!playing)return
 if(now-stamp>=48){seek(cursor+Math.min(250,now-stamp)*+$('rate').value/1000);stamp=now}
 if(cursor>=times.at(-1))pause();else raf=requestAnimationFrame(frame)
}
$('play').onclick=()=>{
 if(!pair.length)return
 if(playing)return pause()
 if(cursor>=times.at(-1))seek(1)
 playing=true;$('play').textContent='Ⅱ 暫停';stamp=performance.now();raf=requestAnimationFrame(frame)
}
$('slider').oninput=e=>{pause();seek(+e.target.value)}
$('next').onclick=()=>step(1);$('back').onclick=()=>step(-1)
$('metric').onchange=$('view').onchange=$('layer').onchange=render
document.onkeydown=e=>{
 if(!pair.length||['INPUT','SELECT','BUTTON','SUMMARY','A'].includes(e.target.tagName))return
 if(e.key===' '){e.preventDefault();$('play').click()}
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}
}
function select(l='v10',r='v13',jump=null){
 const info=manifest[$('seed').value],keys=Object.keys(info)
 for(const id of ['left','right'])$(id).replaceChildren(...keys.map(k=>new Option(info[k].label||k,k)))
 $('left').value=keys.includes(l)?l:keys[0]
 $('right').value=keys.includes(r)&&r!==$('left').value?r:keys.find(k=>k!==$('left').value)
 load(false,jump)
}
function finishTable(){
 const board=$('finishes')
 board.replaceChildren()
 for(const [seed,group] of Object.entries(manifest)){
   if(isBlind(group))continue
   const row=document.createElement('div')
   row.className='lab-panel'
   const title=document.createElement('b')
   title.textContent='地圖 '+seed
   row.append(title)
   for(const key of ['v13','v13range','v13steady']){
     if(!group[key])continue
     if(key==='v13steady'&&group.v13range?.hash===group.v13steady.hash)continue
     const entry=group[key],link=document.createElement('a')
     link.href='#'+seed+'/'+(key==='v13'?'v10':'v13')+'/'+key
     link.append(key==='v13'?'原版':key==='v13range'?'依路程':'固定 700')
     const pair=document.createElement('span')
     for(const [i,side] of entry.summary.entries()){
       const value=document.createElement('span')
       value.className=i?'east':'west'
       value.textContent=recorded(side.rcl5,entry)?fmt(side.rcl5):missing(entry)
       value.title=sides[i]+' RCL 5'
       if(i)pair.append(' / ')
       pair.append(value)
     }
     link.append(pair)
     row.append(link)
   }
   board.append(row)
 }
}
const blindMaps=()=>Object.entries(manifest).filter(([,g])=>isBlind(g)).sort(([,a],[,b])=>(a.v13.blindIndex??Infinity)-(b.v13.blindIndex??Infinity))
const routeKind=g=>g.v13.controllerSteps>25?'long':'short'
function filterRoutes(kind){
 for(const b of $('routes').children)b.setAttribute('aria-pressed',String(b.dataset.kind===kind))
 for(const row of $('blindRows').rows)row.hidden=kind!=='all'&&row.dataset.kind!==kind
}
function blindTable(){
 const maps=blindMaps()
 $('blind').hidden=!maps.length
 $('historyBoard').hidden=!$('finishes').childElementCount
 if(!maps.length)return
 $('blindCount').textContent=maps.length+' 圖 · RCL 5 < 30,000 tick'
 $('blindTotals').replaceChildren()
 for(const [j,key] of blindVersions.entries()){
   const counts=maps.map(([,g])=>sides.filter((_,i)=>passes(g[key]?.summary?.[i]?.rcl5,g[key])).length)
   const total=counts.reduce((a,b)=>a+b,0),both=counts.filter(n=>n===2).length
   const line=document.createElement('span')
   line.innerHTML=versionNames[j]+' <b>'+total+'/'+(maps.length*2)+'</b> 起點 · 雙方達標 <b>'+both+'/'+maps.length+'</b> 圖'
   $('blindTotals').append(line)
 }
 for(const b of $('routes').children){
   const kind=b.dataset.kind
   const list=maps.filter(([,g])=>kind==='all'||routeKind(g)===kind)
   const counts=blindVersions.map(k=>list.reduce((n,[,g])=>n+g[k].summary.filter(s=>passes(s.rcl5,g[k])).length,0))
   b.innerHTML='<b>'+b.textContent+'</b><span>原版 '+counts[0]+'/'+(list.length*2)+'　整合 '+counts[1]+'/'+(list.length*2)+'</span>'
   b.onclick=()=>filterRoutes(kind)
 }
 blindRows()
}
function blindRows(){
 const metric=$('blindMetric').value,atCutoff=metric==='up30'||metric==='progress30'
 $('blindKey').textContent=atCutoff?
   '只列 T30,000 實測值。提前完賽的場次沒有此時刻的快照。':
   metric==='rcl5'?'✓ 早於 30,000 tick　底線表示 30,000 tick 或更晚。':'數字為首達該等級的 tick。'
 $('blindRows').replaceChildren()
 for(const [seed,g] of blindMaps()){
   const row=$('blindRows').insertRow()
   row.dataset.seed=seed
   row.dataset.kind=routeKind(g)
   row.classList.toggle('selected',seed===$('seed').value)
   const th=document.createElement('th')
   th.scope='row';th.textContent=seed;th.dataset.steps=g.v13.controllerSteps+' 步';th.setAttribute('aria-label',seed+' 地圖，'+th.dataset.steps);row.append(th)
   for(const [j,key] of blindVersions.entries())for(const [i,name] of sides.entries()){
     const entry=g[key],s=entry?.summary?.[i],value=s?.[metric]
     const cell=row.insertCell()
     cell.className=i?'east':'west'
     const link=document.createElement(canReplay(g)?'a':'span')
     let tick=entry?.end||g.v13.end
     if(!atCutoff&&recorded(value,entry)){
       tick=value
       link.textContent=fmt(value)
       if(metric==='rcl5')link.className=passes(value,entry)?'pass':'late'
     }else if(atCutoff&&entry?.end>=cutoff&&Number.isFinite(value)){
       tick=cutoff
       if(metric==='progress30'){
         const level=document.createElement('span')
         level.className='level';level.textContent='RCL '+fmt(s.rcl30)
         link.append(level,' ')
       }
       link.append(fmt(value))
     }else{
       link.className='miss'
       link.textContent=atCutoff&&entry?.end>=cutoff?'無紀錄':
         atCutoff&&entry?.status==='complete'?'先完賽':missing(entry)
     }
     const label=seed+' '+versionNames[j]+' '+name+' '+$('blindMetric').selectedOptions[0].textContent+' '+link.textContent
     if(canReplay(g)){
       link.href='#'+seed+'/v13/v13range/'+tick
       link.title=label+' · 跳到 T'+fmt(tick)
       link.setAttribute('aria-label',link.title)
       link.onclick=e=>{
         if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
         e.preventDefault()
         if(location.hash!==link.hash)history.pushState(null,'',link.hash)
         if($('seed').value===seed&&$('left').value==='v13'&&$('right').value==='v13range'&&pair.length===2){
           pause();seek(tick);$('result').scrollIntoView({block:'start'})
         }else show(tick)
       }
     }else link.title=label+' · 尚無可對照的回放'
     cell.append(link)
   }
 }
 filterRoutes($('routes').querySelector('[aria-pressed=true]').dataset.kind)
}
function show(jump=null){
 const [s,l,r,t]=location.hash.slice(1).split('/')
 if(!jump&&/^\d{1,5}$/.test(t)&&+t>0)jump=+t
 const unseen=blindMaps().filter(([,g])=>canReplay(g)).map(([seed])=>seed)
 const history=Object.keys(manifest).filter(k=>!isBlind(manifest[k])&&Object.keys(manifest[k]).length>=2)
 const keys=[...unseen,...history]
 if(!keys.length)throw Error('尚無可對照的場次')
 $('seed').replaceChildren()
 for(const [label,list] of [['新地圖盲測',unseen],['歷史對照',history]]){
   if(!list.length)continue
   const group=document.createElement('optgroup')
   group.label=label;group.append(...list.map(k=>new Option(k,k)));$('seed').append(group)
 }
 $('seed').value=keys.includes(s)?s:unseen[0]||(history.includes('41019')?'41019':keys[0])
 $('historyBoard').open=!unseen.length||!isBlind(manifest[$('seed').value])
 $('blind').open=isBlind(manifest[$('seed').value])||!unseen.length
 const ready=manifest[$('seed').value].v13range
 select(l||(ready?'v13':'v10'),r||(ready?'v13range':'v13'),jump)
}
$('blindMetric').onchange=blindRows
$('seed').onchange=()=>{
 const blind=isBlind(manifest[$('seed').value])
 $('historyBoard').open=!blind;$('blind').open=blind
 select($('left').value,$('right').value)
}
for(const id of ['left','right'])$(id).onchange=()=>{
 const other=$(id==='left'?'right':'left')
 if(other.value===$(id).value)other.value=[...other.options].find(o=>o.value!==other.value).value
 load(true)
}
$('swap').onclick=()=>{
 const a=$('left').value;$('left').value=$('right').value;$('right').value=a;load(true)
}
window.addEventListener('hashchange',()=>show())
$('note').textContent='讀取地圖清單…'
fetch('manifest.json?blind=10').then(res=>res.json()).then(m=>{manifest=m
 for(const group of Object.values(m)){
   // When the AI modules are identical, reference the one measured race.
   if(!group.v13range&&group.v13steady?.alsoRange)
     group.v13range={...group.v13steady,label:'V13 依路程換代（同 700）'}
 }
 finishTable()
 blindTable()
 show()}).catch(e=>{$('note').textContent='無法讀取地圖清單。'+e.message})
