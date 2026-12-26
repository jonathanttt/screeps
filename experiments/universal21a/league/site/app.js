'use strict'
const $=id=>document.getElementById(id)
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:2}):'—'
const signed=n=>(n>0?'+':'')+fmt(n)
const mark=n=>'<b class="'+(n<0?'bad':'good')+'">'+signed(n)+'</b>'
const nameOf=v=>({O:'V21.O',P:'V21.P',A:'A 穩產',B:'B 擴張',C:'C 護衛保命',D:'D 按到貨接班'})[v]||v
const stageOf=s=>({train:'訓練',round1:'第一輪',round2:'第二輪'})[s]
const table=(head,rows)=>'<table><thead><tr>'+head.map(k=>'<th>'+k+'</th>').join('')+
  '</tr></thead><tbody>'+rows.map(({cols,id})=>'<tr data-key="'+(id||'')+'">'+cols.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const btn=(text,fn)=>{const b=document.createElement('button');b.textContent=text;b.onclick=fn;return b}
const tint=['#00694d','#26549d','#9f5500'], inkColors=['#78e8bf','#87baff','#ffc574']
const curves=['#285ca2','#c34266']
const metricNames={score:'總分',delivered:'外礦交貨',upgrades:'升級投入',spawn:'孵化費',military:'軍費',losses:'戰損',liquid:'流動能源',storage:'Storage'}
const planning={expand:'擴張',economy:'經營',rebuild:'重建',recover:'復產',emergency:'應變',reserve:'儲備',sprint:'衝刺'}
const orders={raid:'襲擾',escort:'護航',wait:'等待',defend:'防守',survey:'偵察'}
const roles=['挑戰','守擂','固定']
let data,current,games,group,epoch=0,playing=0,frame,tri,time
const colors={}
const label=i=>tri.players[i].version
const active=()=>data.pairs.filter(p=>p.group===group)
const played=p=>p.progress.map(x=>x.tick).filter(Boolean)
function summary(){
  const total=data.pairs.length,scored=data.pairs.filter(p=>p.result).length
  const completed=data.pairs.flatMap(p=>p.progress).filter(r=>r.done).length
  $('progress').innerHTML='<strong>'+scored+' / '+total+' 組已計分</strong><progress aria-label="已完賽局數" max="'+Math.max(1,total*2)+'" value="'+completed+'"></progress><span>已排定 '+total*2+' 局，完賽 '+completed+' 局</span>'
  $('groups').replaceChildren(...data.groups.map(g=>{
    const b=btn(stageOf(g.key),()=>select(g.key))
    b.dataset.stage=g.key
    return b
  }))
}
function standings(){
  const stages=data.standings.filter(r=>r.stage===group).sort((x,y)=>x.a.localeCompare(y.a))
  const config=data.groups.find(g=>g.key===group)
  const pairs=active()
  $('schedule').textContent=config.maps+' 張地圖 · 每張兩局 · 每局 '+fmt(config.ticks)+' tick。'+
    (group==='train'?'四進一，訓練只用來篩選策略。只列已鎖定的組合。':'正式輪須過半數地圖同時贏兩家，且平均總分高於兩家。')
  $('ranking').innerHTML=stages.length?table(['配對','計分圖','勝守擂者','勝兩家','挑戰者均分','守擂者均分','Counter+ 均分','對較強者平均分差','判定'],stages.map(r=>{
    const left=[nameOf(r.a)+' vs '+r.b,r.played+' / '+r.planned]
    const status=!r.complete?'未完賽':group==='train'?'訓練完成':r.qualified?'達標':'未達標'
    return {cols:[...left,r.data?.duelWins??'—',r.data?.wins??'—',...[0,1,2].map(i=>fmt(r.data?.rows[i].score)),r.data?mark(r.data.margin):'—',status]}
  })):''
  const done=pairs.filter(p=>p.result)
  const flips=done.filter(p=>p.result.legs[0]*p.result.legs[1]<0)
  $('finding').textContent=!pairs.length?'本階段已保留種子，尚未收到鎖定的參賽組合。':
    !done.length?'等同一張圖的正反兩局都完成，再計算比分。可先觀看已存檔的影格。':
    '已計分的 '+done.length+' 組中，有 '+flips.length+' 組在交換出生點後反轉勝負。'+
    (done.length===pairs.length?'':'未完成的地圖不列入均分。')
  $('pairs').innerHTML=!pairs.length?'':table(['配對','地圖','第一局分差','換位分差','平均分差','尾段收入差 / tick','同勝兩家','回放'],pairs.map(p=>{
    const r=p.result
    return {id:p.id,cols:[p.a+' vs '+p.b,p.seed,...p.progress.map((s,i)=>r?mark(r.legs[i]):s.done?'已完賽':s.tick?'T'+fmt(s.tick):'未收錄'),
      r?mark(r.gap):'—',r?mark(r.tailGap):'—',r?(r.gap>0&&r.aheadCounter?'是':'否'):'—',p.file?'<button data-id="'+p.id+'">播放 ↘</button>':'待收錄']}
  }))
}

async function read(p){
  const res=await fetch(p.file+'?v='+p.sha.slice(0,12))
  if(!res.ok)throw Error('回放檔案 '+res.status)
  const bytes=await res.arrayBuffer()
  const hex=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
  if(hex!==p.sha)throw Error('回放校驗失敗，請重新整理頁面。')
  const scenes=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
  if(scenes.length!==2||scenes.some((d,i)=>(d?.frames.at(-1).tick||0)!==p.progress[i].tick))throw Error('記錄時間不符')
  return scenes
}
function rankingRows(d,j,k){
  if(!d||!d.frames[k])return []
  const f=d.frames[k]
  return f.obs.map((o,i)=>{
    const tag='<b style="color:'+tint[i]+'">'+labelOf(d,i)+'</b>'
    const decision=[o.phase,planning[o.mode]||o.mode,orders[o.task]||o.task].filter(Boolean).join(' · ')||'—'
    return {cols:[j?'換位':'第一局',tag,decision,o.rcl,fmt(o.score),fmt(o.upgrades),fmt(o.delivered),fmt(o.spawn),fmt(o.military),fmt(o.heal),fmt(o.dual),fmt(o.withdraw),fmt(o.losses),fmt(o.liquid)]}
  })
}
function labelOf(d,i){return d.players[d.roles[i]].version}
function panel(d,j,k){
  const el=$('map'+j),status=$('status'+j)
  frame=d?.frames[k]
  status.hidden=!!frame
  el.hidden=!frame
  if(!frame){
    $('gap'+j).textContent=''
    $('seat'+j).textContent=''
    status.textContent=d?'本局只收錄到 T'+fmt(d.frames.at(-1).tick)+'，請拖回先前時間。':'本局尚未收錄。'
    return
  }
  tri=d
  const delta=frame.obs[0].score-frame.obs[1].score
  $('gap'+j).textContent=current.a+' − '+current.b+'　'+signed(delta)
  $('seat'+j).innerHTML=d.roles.map((seat,i)=>'<b style="color:'+inkColors[i]+'">'+d.players[seat].version+' · '+d.rooms[d.players[seat].room]+'</b>').join('　')
  drawMap(el)
}
function plot(){
  const key=$('metric').value,el=$('curve'),ctx=el.getContext('2d'),w=el.width,h=el.height
  const lines=games.map(g=>g?.frames.map(f=>f.obs[0][key]-f.obs[1][key])||[])
  const max=Math.max(1,...lines.flat().map(Math.abs)),n=Math.max(...played(current))
  const x=t=>18+(w-36)*t/n,y=v=>h/2-v/max*(h/2-24)
  ctx.clearRect(0,0,w,h)
  for(const v of [max,0,-max]){
    ctx.beginPath();ctx.moveTo(18,y(v));ctx.lineTo(w-18,y(v));ctx.lineWidth=2;ctx.strokeStyle=v?'#d5dee7':'#8f9fb4';ctx.stroke()
  }
  lines.forEach((line,j)=>{
    ctx.strokeStyle=curves[j];ctx.lineWidth=3.5;ctx.beginPath()
    line.forEach((v,k)=>ctx.lineTo(x(games[j].frames[k].tick),y(v)))
    ctx.stroke()
  })
  ctx.beginPath();ctx.moveTo(x(time),0);ctx.lineTo(x(time),h);ctx.lineWidth=2;ctx.strokeStyle='#233c5599';ctx.stroke()
  ctx.fillStyle='#465e75';ctx.font='20px system-ui'
  ctx.fillText(signed(max),18,18);ctx.fillText(signed(-max),18,h-3)
  $('linekey').innerHTML=lines.map((l,j)=>'<b style="color:'+curves[j]+'">'+(j?'換位':'第一局')+' '+(l[+$('time').value]==null?'—':signed(l[+$('time').value]))+'</b>').join('　')
}
function jump(k,write=true){
  k=Math.min(Math.max(0,Math.round(k)),+$('time').max)
  time=k*50||1
  $('time').value=k
  $('clock').textContent='T'+fmt(time)+' / '+fmt(Math.max(...played(current)))
  $('asof').textContent='T'+fmt(time)
  games.forEach((d,j)=>panel(d,j,k))
  $('ledger').innerHTML=table(['場次','玩家','決策','RCL','總分','升級','外礦交貨','孵化費','軍費','HEAL','射擊兼治療','其中拉距','戰損','流動能源'],
    games.flatMap((d,j)=>rankingRows(d,j,k)))
  plot()
  if(!playing&&write)history.replaceState(null,'','#'+[current.id,time,$('zoom').value].join('/'))
}
function pause(){
  cancelAnimationFrame(playing)
  playing=0
  $('play').textContent='播放'
}
function seek(t){
  pause()
  jump(t/50)
}
async function replay(p,tick,room=-1,write=true){
  const stamp=++epoch
  pause()
  current=p
  games=null
  $('field').hidden=false
  $('controller').hidden=$('comparison').hidden=$('zoom').hidden=true
  $('title').textContent=nameOf(p.a)+' vs '+nameOf(p.b)+'　·　'+p.seed
  $('notice').hidden=false
  $('notice').textContent='正在核對回放…'
  for(const tr of $('pairs').querySelectorAll('tr'))tr.classList.toggle('selected',tr.dataset.key===p.id)
  try{
    const runs=await read(p)
    if(epoch!==stamp)return
    games=runs
    const rooms=games.find(Boolean).rooms
    $('zoom').replaceChildren(new Option('九房全圖',-1),...rooms.map((r,j)=>new Option(r,j)))
    $('zoom').value=rooms[room]?room:-1
    $('controller').hidden=$('comparison').hidden=$('zoom').hidden=false
    $('notice').textContent=p.result?'兩局平均分差 '+signed(p.result.gap)+'。最後 '+fmt(p.result.tailTicks)+' tick 收入差 '+signed(p.result.tailGap)+' / tick。':
      '尚未計分。'+p.progress.map((s,i)=>(i?'第二局':'第一局')+(s.done?'已完賽':s.tick?'已到 T'+fmt(s.tick):'待收錄')).join('，')+'。'
    const names=[p.a,p.b,'Counter+']
    names.forEach((n,i)=>colors[n]=inkColors[i])
    $('legend').innerHTML=names.map((n,i)=>'<b style="color:'+tint[i]+'">● '+roles[i]+' · '+nameOf(n)+'</b>').join('')
    const n=Math.max(...played(p))
    $('time').max=n/50
    const moments=new Set([1,...[1000,3000,5000,10000,15000].filter(t=>t<n),...played(p)])
    $('jumps').replaceChildren(...[...moments].sort((a,b)=>a-b).map(t=>btn('T'+fmt(t),()=>seek(t))))
    jump((tick||Math.min(...played(p)))/50,write)
  }catch(e){if(stamp===epoch)$('notice').textContent='讀取失敗。'+e.message}
}
function select(stage,id,tick,r,write=true){
  group=stage
  const rows=active()
  for(const b of $('groups').children)b.setAttribute('aria-pressed',b.dataset.stage===group)
  standings()
  const chosen=rows.find(p=>p.id===id&&p.file)||rows.find(p=>p.result)||rows.find(p=>p.file)
  if(chosen)replay(chosen,tick,r,write)
  else{
    pause()
    epoch++
    $('field').hidden=true
    if(write)history.replaceState(null,'','#'+group)
  }
}
function route(){
  const [id,time,room]=location.hash.slice(1).split('/')
  const p=data.pairs.find(x=>x.id===id)
  const g=data.groups.find(g=>g.key===id)
  if(!g&&!p&&group)return
  const fallback=data.groups.findLast(g=>data.pairs.some(p=>p.group===g.key&&p.file))||data.groups[0]
  select(p?.group||g?.key||fallback.key,id,+time,+room,false)
}
$('pairs').onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  replay(active().find(p=>p.id===b.dataset.id))
  $('field').scrollIntoView()
}
$('play').onclick=()=>{
  if(playing){pause();jump(+$('time').value);return}
  const max=+$('time').max
  if(+$('time').value===max)jump(0)
  let start=performance.now(),tick=time
  $('play').textContent='暫停'
  function step(now){
    tick+=(now-start)*Number($('speed').value)/1000
    start=now
    const k=Math.floor(tick/50)
    if(k>=max){pause();jump(max);return}
    if(k>+$('time').value)jump(k)
    playing=requestAnimationFrame(step)
  }
  playing=requestAnimationFrame(step)
}
$('time').oninput=()=>{pause();jump(+$('time').value)}
$('zoom').onchange=()=>jump(+$('time').value)
for(const i of [0,1])$('map'+i).onclick=e=>{
  const box=e.currentTarget.getBoundingClientRect()
  $('zoom').value=+$('zoom').value===-1 ? Math.floor((e.clientX-box.left)*3/box.width)+3*Math.floor((e.clientY-box.top)*3/box.height) : -1
  $('zoom').onchange()
}
$('metric').replaceChildren(...Object.entries(metricNames).map(([k,v])=>new Option(v,k)))
$('metric').onchange=plot
$('curve').onclick=e=>{
  const box=e.currentTarget.getBoundingClientRect()
  seek(((e.clientX-box.left)*1100/box.width-18)/1064*Math.max(...played(current)))
}
fetch('manifest.json',{cache:'no-cache'}).then(r=>{
  if(!r.ok)throw Error('索引 '+r.status)
  return r.json()
}).then(d=>{
  data=d
  summary()
  route()
  window.addEventListener('hashchange',route)
}).catch(e=>{$('progress').textContent='暫時無法讀取比賽紀錄。'+e.message})
