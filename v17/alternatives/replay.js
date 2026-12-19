'use strict'
;(()=>{
const $=id=>document.getElementById(id),site=globalThis.series172
const {ticks,rows}=site
const names=['持續爭礦','撤退轉礦','原地等待'],inks=['#ffae74','#67e4c7','#c4a1ff']
const roles={miner:'礦工',truck:'貨車',guard:'固定護衛',raider:'近戰兵',envoy:'預約工',leaseA:'預約工 A',leaseB:'預約工 B',patrol:'機動守衛',feeder:'補給車'}
const glyphs={miner:'礦',truck:'車',guard:'衛',raider:'兵',envoy:'約',leaseA:'約',leaseB:'約',patrol:'防',feeder:'補'}
const fmt=n=>Math.round(n).toLocaleString('en-US').replace('-','−')
const color=['#67e4c7','#ffae74'],labels=['西','東'],gold='#f4d881'
const num=(a,b)=>Math.max(1,Math.min(a,Math.round(b)))
const title=m=>m.seed+' · 預約餘 '+m.remaining+' tick · '+(m.guarded?'有護衛':'無護衛')
const raw=globalThis.replay172=Object.create(null)
let row,meta,pair,t=88,playing=false,baseTime=0,serial=0,rosters,charts
const boards=names.map((label,i)=>{
  const a=document.createElement('article')
  a.innerHTML='<div class="bar"><h3>'+label+'</h3><span></span></div><canvas class="room" role="img" aria-label="'+label+'的外礦位置與行動"></canvas><div class="stats"><span class="west"></span><span class="east"></span></div><div class="event"></div><span class="detail"></span>'
  $('boards').append(a)
  const b={canvas:a.querySelector('canvas'),lease:a.querySelector('.bar span'),stats:a.querySelectorAll('.stats span'),evt:a.querySelector('.event'),detail:a.querySelector('.detail')}
  b.canvas.onclick=e=>{
    if(!pair)return
    const {left,top}=b.canvas.getBoundingClientRect(),{coord,step}=b
    const ds=pair[i][t-1].creeps.map(c=>{
      const [x,y]=coord(c[3],c[4],c[5])
      return [Math.hypot(e.clientX-left-x,e.clientY-top-y),c]
    }).sort((a,b)=>a[0]-b[0])
    b.selected=ds.length&&ds[0][0]<Math.max(13,step)?ds[0][1][0]:null
    refresh()
  }
  return b
})
function request(id){
  if(raw[id])return Promise.resolve()
  return new Promise((resolve,reject)=>{
    const s=document.createElement('script')
    s.onload=resolve;s.onerror=reject;s.src='data/'+id+'.js';document.head.append(s)
  })
}
let raf=0
function stop(){
  cancelAnimationFrame(raf)
  playing=false
  $('play').textContent='播放'
}
function putHash(){
  if(!row||!pair)return
  const hash='#'+row.seed+'/'+row.reach+'/'+t+'/'+$('focus').value
  if(location.hash!==hash)history.replaceState(null,'',hash)
}
function changeTime(n){
  stop();t=num(ticks,n||1);refresh();putHash()
}
function animate(now){
  if(!playing)return
  const elapsed=(now-baseTime)*Number($('speed').value)/1000
  if(elapsed>=1){
    baseTime+=Math.floor(elapsed)*1000/Number($('speed').value)
    t=num(ticks,t+Math.floor(elapsed));refresh()
  }
  if(t<ticks)raf=requestAnimationFrame(animate)
  else {stop();putHash()}
}
function jump(label,at,focus){
  if(!at)return
  const b=document.createElement('button')
  b.textContent=label+' T'+at
  b.onclick=()=>{if(focus)$('focus').value=focus;changeTime(at)}
  $('shortcuts').append(b)
}
async function load(seed,mode,tick){
  const selected=rows.find(r=>r.seed===Number(seed)&&r.reach===mode)
  if(!selected)return
  const n=++serial
  stop();pair=null;row=selected
  meta=row.meta
  t=num(ticks,Number.isFinite(+tick)?+tick:1)
  $('seed').value=row.seed;$('mode').value=row.reach
  $('status').textContent='讀取逐 tick 資料…';$('status').hidden=false;$('play').disabled=true
  $('boards').hidden=true;$('shortcuts').replaceChildren()
  $('evidence').textContent='';$('scoresNow').replaceChildren()
  const id=row.seed+'-'+row.reach
  document.querySelectorAll('tbody tr').forEach(tr=>tr.classList.toggle('active',tr.dataset.id===id))
  try {
    await request(id)
    const bytes=Uint8Array.from(atob(raw[id]),c=>c.charCodeAt(0))
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    const data=await new Response(stream).json()
    if(serial!==n)return
    pair=data
    rosters=pair.map(seq=>{
      const idx=new Map()
      for(const f of seq)for(const c of f.creeps)idx.set(c[0],c)
      return idx
    })
    for(const b of boards)b.selected=null
    const [p,d,w]=row.games
    jump('開局',1,'lane')
    jump('東方續約',p.firstRenew,'control')
    jump('削預約或交戰',p.firstAttack,'control')
    jump('機動反擊',p.firstResponse,'mine')
    if(site.forks[row.seed])jump('爭礦分岔',site.forks[row.seed].tick,'control')
    jump('轉礦開採',d.firstMine,'alt')
    jump('轉礦首筆入庫',d.w.first,'west')
    jump('結算',ticks,'lane')
    $('evidence').innerHTML='<p>結算時，轉礦車跑了 '+d.trips+' 趟，送回 '+fmt(d.w.received)+'。等待組原地守候，在中心礦旁停留 '+fmt(w.inPlace)+' tick，送回 '+fmt(w.w.received)+'。</p>'+
      '<p>持續爭礦共出動 '+p.w.spawned.raider+' 名近戰兵。對方機動守衛主動攻擊 '+p.activeHits+' 次。相較等待組，爭礦讓我方淨額改變 <b>'+fmt(p.w.net-w.w.net)+'</b>，對手淨額改變 <b>'+fmt(p.e.net-w.e.net)+'</b>。</p>'+
      '<p>爭礦組東方採到 '+fmt(p.e.harvest)+'，入庫 '+fmt(p.e.received)+'，其中約 '+fmt(p.e.salvageMin)+'～'+fmt(p.e.salvageMax)+' 來自礦工殘留能源。這部分已含在交貨裡。</p>'
    $('boards').hidden=false;$('status').hidden=true;$('play').disabled=false
    charts=pair.map(sequence=>[0,1].map(i=>sequence.map(f=>f[i][0]-f[i][1])))
    $('scoresNow').innerHTML=names.map((name,k)=>'<div style="color:'+inks[k]+'"><span>'+name+'</span><strong></strong><small>我方淨入庫</small></div>').join('')
    changeTime(t)
  }catch(e){
    if(serial!==n)return
    $('status').textContent='無法開啟此局，請以支援 gzip 解壓縮的新版瀏覽器重新載入。'
    console.error(e)
  }
}
function art(el) {
  const w=el.clientWidth,h=el.clientHeight,d=Math.min(devicePixelRatio||1,2)
  if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){
    el.width=Math.round(w*d);el.height=Math.round(h*d)
  }
  const ctx=el.getContext('2d')
  ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h)
  return {ctx,w,h}
}
function desc(evt,index){
  const [kind,id,n,v,back]=evt
  const actor=rosters[index].get(id),other=rosters[index].get(v)
  if(!actor)return ''
  const label=labels[actor[1]],role=roles[actor[2]]
  if(kind==='hit')return label+role+(back?'反擊':'攻擊')+(other?roles[other[2]]:'')+' '+n
  if(kind==='new')return label+'孵化'+role+' −'+n
  if(kind==='loss')return label+role+'消失'
  return label+({reserve:'續約 +'+n,contest:'削預約 −1',draw:'從倉庫提取 '+n,fill:'補孵化池 '+n,store:'入庫 +'+n,mine:'採礦 +'+n}[kind]||'')
}
function paint(index){
  const b=boards[index],seq=pair[index],f=seq[t-1]
  const [owner,ttl]=f.reservation
  b.lease.textContent=(owner<0?'中立':labels[owner]+'方預約 '+ttl+' tick')+'　中心礦 '+fmt(f.source[0])+'　替代礦 '+fmt(f.alternate[0])
  for(const side of [0,1]){
    const [received,spent]=f[side]
    b.stats[side].textContent=labels[side]+'　入庫 '+fmt(received)+'　孵化 '+fmt(spent)+'　淨 '+fmt(received-spent)
  }
  const priority=['hit','loss','new','store','contest','reserve','fill','draw','mine']
  const events=f.events.slice().sort((a,b)=>priority.indexOf(a[0])-priority.indexOf(b[0]))
  b.evt.textContent=events.map(e=>desc(e,index)).filter(Boolean).join('　·　')||'此 tick 無採集、預約或交戰事件'
  const c=f.creeps.find(c=>c[0]===b.selected)
  b.detail.textContent=c?labels[c[1]]+'方'+roles[c[2]]+' · '+['西方主房','爭奪礦','東方主房','替代房'][c[3]]+' ('+c[4]+', '+c[5]+') · HP '+c[7]+'/'+c[8]+' · 載貨 '+c[6]+(c[9]?' · 孵化中':''):''
  const {ctx:g,w,h}=art(b.canvas),m=meta
  const focus=$('focus').value
  const cfg={lane:[-17,m.y+1,170,12],alt:[m.altX-100,m.y,18,9],supply:[-51,m.y,98,11],mine:[m.x,m.y,19,10],control:[m.ctrl,m.y+3,17,10],east:[62,(m.y+11)/2,34,Math.max(16,m.y-1)],west:[-11,(m.y+11)/2,34,Math.max(16,m.y-1)]}[focus]
  const step=Math.min(w/cfg[2],h/cfg[3])
  const coord=(zone,x,y)=>[w/2+(x+50*(zone===3?-2:zone-1)-cfg[0])*step,h/2+(y-cfg[1])*step]
  b.coord=coord;b.step=step
  const box=(zone,x,y,fill,width=1)=>{
    const [a,b]=coord(zone,x,y),s=step*width
    g.fillStyle=fill;g.fillRect(a-s/2,b-s/2,s,s)
  }
  const circ=(x,y,r,fill,stroke)=>{
    g.beginPath();g.arc(x,y,r,0,Math.PI*2)
    if(fill){g.fillStyle=fill;g.fill()}
    if(stroke){g.lineWidth=1.5;g.strokeStyle=stroke;g.stroke()}
  }
  function line(a,b,ink,thickness=1){
    g.lineWidth=thickness;g.strokeStyle=ink;g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke()
  }
  function label(s,x,y,ink,font){
    g.font='600 '+font+'px system-ui';g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle';g.fillText(s,x,y)
  }
  const z1=coord(1,-.5,0)[0],z2=coord(1,49.5,0)[0]
  g.fillStyle='#142d32';g.fillRect(z1-100*step,0,50*step,h)
  g.fillStyle='#0e252d';g.fillRect(z1,0,z2-z1,h)
  g.fillStyle='#11252c';g.fillRect(z1-50*step,0,50*step,h)
  g.fillStyle='#272328';g.fillRect(z2,0,50*step,h)
  if(step>=5){
    const [a,d]=coord(1,-.5,-.5)
    for(let i=a%step;i<w;i+=step)line([i,0],[i,h],'#ffffff0b')
    for(let i=d%step;i<h;i+=step)line([0,i],[w,i],'#ffffff0b')
  }
  for(const z of [0,1,2,3]){
    for(let y=0;y<50;y++)if(y<m.y-3||y>m.y+5){
      if(z!==3)box(z,0,y,'#070e15')
      if(z!==2)box(z,49,y,'#070e15')
    }
  }
  for(const cx of m.swamps)box(1,cx,m.y,'#45582d')
  for(const edge of [z1-50*step,z1,z2])line([edge,0],[edge,h],'#82a7b65e')
  for(const i of [0,1]){
    const z=i*2
    for(let y=8;y<=9;y++)for(let x=17;x<=26;x++)box(z,x,y,color[i]+'88',.7)
    const [a,d]=coord(z,i?6:43,m.y+3)
    circ(a,d,Math.max(3,step*.55),'#13202a',color[i])
    circ(a,d,Math.max(1.5,step*.3),color[i])
    box(z,i?7:42,m.y,color[i],1)
    box(z,i?7:42,m.y,'#0d1923',.65)
    if(focus===(i?'east':'west'))label('孵化池 '+f.spawns[i]+'　倉庫 '+fmt(f.bank[i]),w/2,h-13,color[i],12)
  }
  const alt=coord(3,m.altX,m.y)
  box(3,m.altX,m.y,gold,Math.max(.92,4/step))
  box(1,m.x,m.y,gold,Math.max(.92,4/step))
  for(const zone of [3,0,2])box(zone,24,14,'#48395a',1)
  if(focus==='alt')label('替代礦 '+fmt(f.alternate[0]),alt[0],alt[1]-step*1.7,gold,11)
  if(focus==='lane'){
    for(const [i,room] of ['我方','爭奪礦','對手','替代礦'].entries()){
      const cx=coord(i,[26,25,2,23][i],m.y)[0]
      label(room,Math.min(w-20,cx),13,'#bdd0dd',11)
    }
  }
  const [sx,sy]=coord(1,m.x,m.y),[ax,ay]=coord(1,m.ctrl,m.y+4)
  g.save();g.translate(ax,ay);g.rotate(Math.PI/4);g.fillStyle='#c4a1ff';g.fillRect(-step*.4,-step*.4,step*.8,step*.8);g.restore()
  if(step>=7&&['mine','control'].includes(focus)){
    label('礦 '+fmt(f.source[0]),sx,sy+step*1.65,gold,11)
    if(ay<h-15)label(owner<0?'中立':labels[owner]+' '+ttl,ax,ay+Math.max(12,step),owner<0?'#dac1ff':color[owner],11)
  }
  for (const [z,x,y] of f.piles)circ(...coord(z,x,y),step*.52,null,gold)
  for (const [z,x,y] of f.tombs)box(z,x,y,'#98a1bc77',.55)
  const pos=c=>coord(c[3],c[4],c[5])
  for(let i=Math.max(1,t-8);i<t;i++)for(const a of seq[i].creeps){
    const old=seq[i-1].creeps.find(b=>b[0]===a[0])
    if(old)line(pos(old),pos(a),color[a[1]]+'66',Math.max(1,step/7))
  }
  const locate=id=>f.creeps.find(c=>c[0]===id)||(t>1?seq[t-2].creeps.find(c=>c[0]===id):null)
  for(const [kind,id,,v] of f.events){
    const obj=locate(id),victim=locate(v)
    if(!obj)continue
    if(kind==='hit'&&victim)line(pos(obj),pos(victim),'#ff546d',3)
    if(kind==='contest'||kind==='reserve')line(pos(obj),[ax,ay],kind==='contest'?'#ff546d':color[obj[1]],2)
  }
  for(const c of f.creeps){
    const [cx,cy]=pos(c),r=Math.max(2.5,step*.43),ink=color[c[1]]
    if(c[9])continue
    circ(cx,cy,r,c[6]?gold:ink,'#07141c')
    if(c[6])circ(cx,cy,r*.62,ink)
    if(c[7]<c[8])circ(cx,cy,r,null,'#ff657f')
    if(r>=6)label(glyphs[c[2]],cx,cy,'#0e1821',Math.min(13,r*1.2))
    if(c[0]===b.selected)circ(cx,cy,r+2,null,'white')
  }
}
function curve(){
  const {ctx:g,w,h}=art($('curve')),top=16,bottom=h-20
  const view=$('compare').value
  const lines=charts.map(([a,b])=>view==='lead'?a.map((v,k)=>v-b[k]):view==='west'?a:b)
  const all=lines.flat()
  const floor=Math.min(0,...all),max=Math.max(...all,1)
  const y=n=>bottom-(bottom-top)*(n-floor)/(max-floor)
  const x=i=>50+(w-61)*i/(ticks-1)
  g.fillStyle='#b0c4d4';g.font='11px system-ui'
  for(const n of new Set([floor,0,max])){
    g.textAlign='right'
    g.fillText(fmt(n),43,y(n)+3)
    g.strokeStyle='#324858';g.beginPath();g.moveTo(50,y(n));g.lineTo(w-11,y(n));g.stroke()
  }
  lines.forEach((line,k)=>{
    g.lineWidth=2;g.strokeStyle=inks[k]
    g.beginPath();line.forEach((v,i)=>g.lineTo(x(i),y(v)));g.stroke()
  })
  g.setLineDash([]);g.lineWidth=1;g.strokeStyle='#edf7ff'
  g.beginPath();g.moveTo(x(t-1),top-4);g.lineTo(x(t-1),bottom);g.stroke()
  g.textAlign='center'
  for(const z of [1,250,500,750,1000])g.fillText(z,x(z-1)-(z===1000?5:0),h-3)
}
function refresh(){
  if(!pair)return
  $('time').textContent='T'+t
  $('tick').value=t
  pair.forEach((seq,i)=>{
    $('scoresNow').children[i].querySelector('strong').textContent=fmt(charts[i][0][t-1])
    paint(i)
  })
  curve()
}
function navigate(){
  const [seed,mode,tick,focus]=location.hash.slice(1).split('/')
  if(Array.from($('focus').options).some(opt=>opt.value===focus))$('focus').value=focus
  if(rows.some(r=>r.seed===Number(seed)&&r.reach===mode))load(seed,mode,+tick)
  else if(!row)load(rows[0].seed,'near',88)
}
function init(){
  for(const r of rows.filter(r=>r.reach==='near'))$('seed').add(new Option(title(r.meta),r.seed))
  $('mode').add(new Option('近礦 · x39','near'))
  $('mode').add(new Option('遠礦 · x8','far'))
  $('seed').onchange=$('mode').onchange=()=>load($('seed').value,$('mode').value,t)
  $('focus').onchange=()=>{refresh();putHash()}
  $('compare').onchange=refresh
  $('tick').oninput=()=>changeTime(+$('tick').value)
  $('curve').onclick=e=>changeTime(1+(e.clientX-$('curve').getBoundingClientRect().left-50)/($('curve').clientWidth-61)*(ticks-1))
  $('play').onclick=()=>{
    if(playing){stop();putHash();return}
    if(t===ticks)t=1
    playing=true;baseTime=performance.now();$('play').textContent='暫停'
    raf=requestAnimationFrame(animate)
  }
  for(const seed of site.seeds){
    const group=rows.filter(r=>r.seed===seed)
    const h=document.createElement('h3');h.textContent=title(group[0].meta)
    const table=document.createElement('table')
    table.innerHTML='<thead><tr><th>距離</th><th>策略</th><th>我方</th><th>我方入庫</th><th>對手</th><th>相差</th></tr></thead><tbody></tbody>'
    for(const r of group)for(const [i,g] of r.games.entries()){
      const tr=table.tBodies[0].insertRow()
      tr.dataset.id=r.seed+'-'+r.reach
      const a=document.createElement('a')
      const at=g.firstResponse||g.firstMine||ticks
      const focus=i===1?'alt':i===2?'control':'mine'
      a.href='#'+r.seed+'/'+r.reach+'/'+at+'/'+focus
      a.textContent=(r.reach==='near'?'近礦':'遠礦')+' ↗'
      a.onclick=e=>{
        if(e.ctrlKey||e.metaKey||e.shiftKey)return
        e.preventDefault()
        $('focus').value=focus
        load(r.seed,r.reach,at)
        $('arena').scrollIntoView({block:'start'})
      }
      tr.insertCell().append(a)
      tr.insertCell().textContent=names[i]
      for(const n of [g.w.net,g.w.received,g.e.net,g.w.net-g.e.net])tr.insertCell().textContent=fmt(n)
    }
    $('scoreboard').append(h,table)
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  window.addEventListener('resize',refresh)
  window.addEventListener('hashchange',()=>{navigate();if(/^#\d+/.test(location.hash))$('arena').scrollIntoView()})
  navigate()
}
init()
})()
