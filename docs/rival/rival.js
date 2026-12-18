;(()=>{
'use strict'
const $=id=>document.getElementById(id)
const runs=window.RIVAL?.runs||[]
if (!runs.length) {
  $('loading').textContent='無法載入回放資料，請稍後重新整理。'
  return
}
const fmt=n=>n==null?'—':n.toLocaleString('en-US')
const sides=['west','east'], team=['西方','東方'], color=['#58e6d0','#ff856d']
const cards=sides.map(k=>document.querySelector('article.'+k))
const by=(tag,txt,cls)=>{
  const e=document.createElement(tag)
  if (cls) e.className=cls
  if (txt!=null) e.textContent=txt
  return e
}
const end=r=>r.frames.at(-1).tick
const completion=r=>r.players.map(p=>p.milestones.rcl3||null)
function result(r) {
  const [a,b]=completion(r)
  if (!a&&!b) return [-1,'雙方皆未達標','已記錄至 T'+end(r)]
  if (a===b) return [-1,'同時達標','T'+a]
  const i=!b||a&&a<b?0:1
  return [i,team[i]+'先達 RCL 3 · T'+(i?b:a),a&&b?'領先 '+fmt(Math.abs(a-b))+' tick':team[1-i]+'在 T'+end(r)+' 尚未達標']
}
let run,frame,index=0,boards=[],speed=250,time=0,playing=false,raf=0,at=0,view='both'
const race=()=>run.kind==='competition'
function nearest(t) {
  let a=0,b=run.frames.length-1
  while(a<b) {
    const m=(a+b)>>1
    if(run.frames[m].tick<t) a=m+1
    else b=m
  }
  return a>0&&t-run.frames[a-1].tick<run.frames[a].tick-t?a-1:a
}
function fit(c,w,h) {
  const dpr=Math.min(2.5,window.devicePixelRatio||1)
  const width=Math.round(dpr*w),height=Math.round(dpr*h)
  if (c.width!==width||c.height!==height) { c.width=width;c.height=height }
  const g=c.getContext('2d')
  g.setTransform(width/w,0,0,height/h,0,0)
  return g
}
function circle(g,x,y,r,fill,stroke='',weight=1) {
  g.beginPath();g.arc(x,y,r,0,Math.PI*2)
  if(fill) {g.fillStyle=fill;g.fill()}
  if(stroke) {g.strokeStyle=stroke;g.lineWidth=weight;g.stroke()}
}
function polygon(g,x,y,n,r,fill,stroke) {
  g.beginPath()
  for(let k=0;k<n;k++){
    const a=k*2*Math.PI/n
    g.lineTo(x+Math.sin(a)*r,y-Math.cos(a)*r)
  }
  g.closePath();g.fillStyle=fill;g.fill()
  if(stroke){g.strokeStyle=stroke;g.lineWidth=1;g.stroke()}
}
function ground(board,w) {
  const {j,owner,canvas}=board
  const layer=document.createElement('canvas'),g=fit(layer,w,w)
  const s=w/50,terrain=run.terrain[j],rock=new Path2D(),edges=[]
  const wall=(x,y)=>x<0||y<0||x>49||y>49||terrain[x+50*y]==='1'
  g.fillStyle='#0c1924';g.fillRect(0,0,w,w)
  g.fillStyle='#1b2a37'
  for(let i=0;i<50;i++){
    g.fillRect(s*i,0,.42,w);g.fillRect(0,s*i,w,.42)
  }
  const objects=[run.controllers[j],...run.coords[j]]
  for(let y=0;y<50;y++) for(let x=0;x<50;x++){
    const a=x*s,b=y*s,tile=terrain[x+y*50],k=x*123+y*713+x*y*73
    if(tile==='1') {
      if(objects.some(([u,v])=>x===u&&y===v)) continue
      const n=!wall(x,y-1),e=!wall(x+1,y),d=!wall(x,y+1),l=!wall(x-1,y)
      rock.roundRect(a-.12,b-.12,s+.24,s+.24,[n&&l,n&&e,e&&d,d&&l].map(v=>v?s*.27:0))
      edges.push([a,b,n,e,d,l,k])
    } else if(tile==='2') {
      g.fillStyle=['#315043','#315448','#34564a'][k%3]
      g.fillRect(a,b,s+.1,s+.1)
      for(let i=1;i<=3;i++) {
        g.fillStyle=['','#19392f','#648869','#4e785e'][i]
        g.fillRect(a+s*(.1+k*i%63/100),b+s*(.1+k*(i+5)%69/100),s*.22,s*.13)
      }
    } else if(x===0||x===49) {
      g.fillStyle='#436579';g.fillRect(a,b,s+.2,s+.2)
      g.fillStyle='#a3ccdb';g.fillRect(a+(x===0?0:s*.82),b,s*.18,s+.2)
    }
  }
  g.save();g.shadowColor='#020913';g.shadowBlur=s*.8;g.shadowOffsetY=s*.2
  g.fillStyle='#364959';g.fill(rock);g.restore()
  g.save();g.clip(rock)
  for(const [a,b,n,e,d,l,k] of edges) {
    g.fillStyle=['#37495a','#405365','#3b4b5d','#3d5063'][k%4]
    g.fillRect(a,b,s+.22,s+.22)
    if(n){g.fillStyle='#667f93';g.fillRect(a,b,s+.12,s*.16)}
    if(l){g.fillStyle='#546a7d';g.fillRect(a,b,s*.11,s)}
    if(e){g.fillStyle='#263747';g.fillRect(a+s*.87,b,s*.14,s)}
    if(d){g.fillStyle='#192b3a';g.fillRect(a,b+s*.79,s+.1,s*.22)}
  }
  g.restore()
  if(owner>=0) {
    const [x,y]=run.players[owner].spawn.map(v=>(v+.5)*s)
    const light=g.createRadialGradient(x,y,0,x,y,6*s)
    light.addColorStop(0,color[owner]+'46');light.addColorStop(1,color[owner]+'00')
    g.fillStyle=light;g.fillRect(x-6*s,y-6*s,12*s,12*s)
  }
  board.layer=layer;board.w=w;board.ratio=window.devicePixelRatio
  canvas.width=layer.width;canvas.height=layer.height
}
function footprints(g,room,s) {
  if(!$('trails').checked||!run.tracks?.[room])return
  const now=frame.tick,paint=[new Path2D(),new Path2D()]
  run.tracks[room].forEach((track,k)=>{
    const first=track[0],a=Math.max(now-35,first),b=Math.min(now,first+(track.length-3)/2)
    if(b<=a)return
    const path=paint[run.trackPlayers[room][k]]
    let x,y
    for(let t=a;t<=b;t++){
      const n=(t-first)*2+1
      if(track[n]===x&&track[n+1]===y)continue
      x=track[n];y=track[n+1]
      path[t===a?'moveTo':'lineTo']((x+.5)*s,(y+.5)*s)
    }
  })
  g.lineCap='round';g.lineJoin='round'
  paint.forEach((path,i)=>{
    g.strokeStyle=color[i]+'98';g.lineWidth=Math.max(1.1,s*.26);g.stroke(path)
  })
}
function drawBoard(b) {
  const {canvas,j,owner}=b, w=canvas.clientWidth
  if(!w)return
  if(!b.layer||b.w!==w||b.ratio!==window.devicePixelRatio)ground(b,w)
  const g=fit(canvas,w,w),s=w/50, c=v=>(v+.5)*s, r=Math.max(3,s)
  const room=frame.rooms[j],tone=color[owner]||'#c4cfdd'
  g.drawImage(b.layer,0,0,w,w)
  for(const [x,y,type] of room.structures||[]) if(type==='road'){
    g.fillStyle='#efb54a';g.fillRect(s*x,s*y,s,s)
  }
  for(const [x,y,n] of room.piles) circle(g,c(x),c(y),Math.min(.45,.19+n/500)*r,null,'#dcd5fb',1)
  footprints(g,j,s)
  const names=[]
  const flag=(point,text,tint)=>names.push({x:c(point[0]),y:c(point[1]),text,tint})
  for(const [k,point] of run.coords[j].entries()){
    const x=c(point[0]),y=c(point[1])
    polygon(g,x,y,4,r*1.05,'#171b39','#b7a3fa')
    polygon(g,x,y,4,r*.72,room.sources[k]?'#e2d6ff':'#655c8a')
    flag(point,'礦 '+(k+1),'#e3d8ff')
  }
  const ctrl=run.controllers[j]
  polygon(g,c(ctrl[0]),c(ctrl[1]),6,r*1.12,'#0c1422',tone)
  polygon(g,c(ctrl[0]),c(ctrl[1]),6,r*.58,tone)
  if(owner>=0) {
    const sp=run.players[owner].spawn
    const x=c(sp[0]),y=c(sp[1])
    circle(g,x,y,r*1.22,'#0a1421',tone,Math.max(1.2,s*.25))
    circle(g,x,y,r*.7,tone);circle(g,x,y,r*.35,'#172e3b')
    flag(sp,'基地',tone)
  }
  flag(ctrl,owner<0?'未佔領':'控制器',tone)
  for(const [name,x,y,energy,i] of room.dots) {
    const a=c(x),d=c(y),t=color[i]
    const scout=name.startsWith('s-')
    circle(g,a,d,Math.max(1.5,r*.49),t,'#07141d',Math.min(1,r*.14))
    if(energy>0)circle(g,a,d,Math.max(.65,r*.21),'white')
    if(scout){
      g.setLineDash([3,2]);circle(g,a,d,r*1.2,null,t,1.3);g.setLineDash([])
    }
  }
  if(!$('labels').checked||w<165)return
  const size=w<255?9:w<380?10:11
  g.font='600 '+size+'px system-ui,"Microsoft JhengHei",sans-serif'
  g.textBaseline='middle';g.textAlign='center'
  const boxes=[]
  for(const {x,y,text,tint} of names) {
    const tw=g.measureText(text).width+9,h=size+6,delta=r*1.5
    const options=[[x-tw/2,y-delta-h],[x-tw/2,y+delta],[x+delta,y-h/2],[x-delta-tw,y-h/2]]
    let best=Infinity,slot
    for(let [a,d] of options) {
      a=Math.max(1,Math.min(w-tw-1,a));d=Math.max(1,Math.min(w-h-1,d))
      const inside=(u,v,pad)=>u>=a-pad&&u<=a+tw+pad&&v>=d-pad&&v<=d+h+pad
      const penalty=80*names.filter(p=>inside(p.x,p.y,r)).length+
        100*boxes.filter(([l,t,len])=>a<l+len+1&&a+tw>l-1&&d<t+h+1&&d+h>t-1).length+
        room.dots.filter(([,u,v])=>inside(c(u),c(v),r*.33)).length
      if(penalty<best){slot=[a,d,tw];best=penalty}
    }
    if(best>=80)continue
    const [a,d]=slot;boxes.push(slot)
    g.fillStyle='#06101bf0';g.beginPath();g.roundRect(a,d,tw,h,3);g.fill()
    g.fillStyle=tint;g.fillText(text,a+tw/2,d+h/2)
  }
}
function locate(b,e) {
  const rect=b.canvas.getBoundingClientRect(),j=b.j
  const x=Math.floor(50*(e.clientX-rect.left)/rect.width),y=Math.floor(50*(e.clientY-rect.top)/rect.height)
  if(x<0||y<0||x>49||y>49)return
  const match=([a,d])=>x===a&&y===d
  const room=frame.rooms[j],items=[run.rooms[j]+' ('+x+', '+y+')']
  const k=run.coords[j].findIndex(match)
  if(k>=0)items.push('礦 '+(k+1)+' 剩餘 '+fmt(room.sources[k]))
  else if(match(run.controllers[j])) items.push(b.owner<0?'中立控制器':'控制器 RCL '+frame.scores[b.owner].rcl)
  else if(b.owner>=0&&match(run.players[b.owner].spawn))items.push('基地能源 '+fmt(frame.scores[b.owner].bank))
  else items.push(['平原','岩壁','沼澤'][run.terrain[j][x+y*50]])
  for(const [name,a,d,n,i] of room.dots) if(x===a&&y===d)items.push(team[i]+' '+name+' 攜帶 '+n)
  for(const [a,d,n] of room.piles) if(x===a&&y===d)items.push('地面能源 '+n)
  $('inspect').textContent=items.join('　')
}
function bars(root,a,b) {
  const [left,right]=root.querySelectorAll('i')
  left.style.width=(a+b?100*a/(a+b):0)+'%'
  right.style.width=(a+b?100*b/(a+b):0)+'%'
}
function contest() {
  const scores=frame.scores
  const people=frame.rooms[1].dots
  const counts=[0,1].map(i=>people.filter(t=>t[4]===i).length)
  $('presence').textContent='西 '+counts[0]+' · 東 '+counts[1]
  bars(document.querySelector('.neutral'),...scores.map(s=>s.remoteHarvest))
  document.querySelector('#contest .stamp').textContent='T'+frame.tick
  scores.forEach((s,i)=>$('capture'+i).textContent=fmt(s.remoteHarvest))
  document.querySelectorAll('.ore>div').forEach((el,k)=>{
    const values=scores.map(s=>s['mine'+k])
    el.querySelector('h3').textContent='礦點 '+(k+1)+' ('+run.coords[1][k].join(', ')+')'
    bars(el,...values)
    el.querySelector('p').replaceChildren(...values.map((n,i)=>by('span',team[i]+' '+fmt(n),sides[i])))
  })
  $('freight').replaceChildren(...scores.map((s,i)=>{
    const el=by('div',null,sides[i])
    el.append(by('strong',team[i]),by('span','採得 '+fmt(s.remoteHarvest)),by('span','運回 '+fmt(s.returned)),by('span',fmt(s.trips)+' 趟'))
    return el
  }))
  const same=[0,1].filter(k=>scores.every(s=>s['mine'+k]>0))
  const encounters=(run.contest||[]).flatMap(({first,ticks},i)=>first&&first<=frame.tick?
    ['礦 '+(i+1)+' 首次同時開採於 T'+first+(frame.tick===end(run)?'，全場共 '+fmt(ticks)+' tick':'')]:[])
  const shared=same.length?'雙方都採過'+same.map(k=>'礦 '+(k+1)).join('、')+'。':'目前尚未採過同一座礦。'
  $('contact').textContent=shared+(encounters.length?encounters.join('。')+'。':same.length?'目前沒有同一 tick 開採同一座礦的紀錄。':'')+
    '運回量只計工人把新取得的能源帶回自己房間時的淨增量。'
}
function updateScore() {
  const scores=frame.scores
  scores.forEach((s,i)=>{
    const el=cards[i],pct=Math.min(100,100*s.upgrades/45200)
    el.querySelector('.code').textContent=run.rooms[run.players[i].room]
    el.querySelector('.rcl').textContent='RCL '+s.rcl+' · '+(pct>=100?100:Math.floor(pct))+'%'
    el.querySelector('.bar i').style.width=pct+'%'
    el.querySelectorAll('.numbers b').forEach((b,j)=>b.textContent=fmt([s.upgrades,s.harvested,s.alive][j]))
  })
  const [i,title,note]=result(run)
  let summary
  if (frame.tick===end(run)) summary=[i,title,note]
  else if(scores.some(s=>s.rcl>=3)) summary=[i,title,'']
  else {
    const diff=scores[0].upgrades-scores[1].upgrades
    summary=diff?[diff>0?0:1,team[diff>0?0:1]+'暫時領先',fmt(Math.abs(diff))+' 升級點']:
      [-1,'雙方升級進度相同','']
  }
  $('result').replaceChildren(by('strong',summary[1],sides[summary[0]]),by('span',summary[2]))
  if(race()) contest()
}
const plot=$('plot'), metric=$('metric')
let curveBounds
function chart(){
  const w=plot.clientWidth,h=plot.clientHeight
  if(!w||!h)return
  const g=fit(plot,w,h),k=metric.value,max=end(run)
  const left=49,top=12,bottom=h-23,width=w-left-11
  curveBounds=[left,width]
  const maxValue=Math.max(1,...run.frames.flatMap(f=>f.scores.map(s=>s[k])))
  const unit=10**Math.floor(Math.log10(maxValue))
  const ceiling=Math.ceil(maxValue/unit*2)*unit/2
  const x=t=>left+width*t/max, y=n=>bottom-(bottom-top)*n/ceiling
  g.clearRect(0,0,w,h);g.font='11px Consolas,monospace';g.textBaseline='middle'
  for(let i=0;i<=4;i++) {
    const v=Math.round(ceiling*i/4),row=y(v)
    g.strokeStyle='#293b4d';g.beginPath();g.moveTo(left,row);g.lineTo(w-10,row);g.stroke()
    g.textAlign='right';g.fillStyle='#a3b9cc';g.fillText(fmt(v),left-7,row)
  }
  const step=w<600?1000:500
  for(let n=0;n<=max;n+=step) {
    g.textAlign='center'
    if(x(n)<w-17)g.fillText('T'+n,x(n),h-9)
  }
  g.strokeStyle='#dceafa9c';g.lineWidth=1;g.beginPath()
  g.moveTo(x(frame.tick),top);g.lineTo(x(frame.tick),bottom);g.stroke()
  color.forEach((v,i)=>{
    g.strokeStyle=v;g.lineWidth=2;g.beginPath()
    run.frames.forEach((f,j)=>g[j?'lineTo':'moveTo'](x(f.tick),y(f.scores[i][k])))
    g.stroke()
    circle(g,x(frame.tick),y(frame.scores[i][k]),4,v,'#142131')
  })
  $('totals').replaceChildren(...frame.scores.map((s,i)=>by('span',team[i]+' '+fmt(s[k]),sides[i])),by('span','T'+frame.tick))
  $('plotNote').textContent='點曲線跳至最近的實測畫面。'+(k==='upgrades'?'進度條以升至 RCL 3 所需的 45,200 點為目標，達標後仍可繼續累積點數。':'')
}
function display() {
  frame=run.frames[index]
  $('clock').textContent='T'+frame.tick+' / '+end(run)
  $('seek').value=frame.tick
  $('seek').setAttribute('aria-valuetext','第 '+frame.tick+' tick')
  $('events').querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',Number(btn.dataset.tick)===frame.tick))
  updateScore()
  boards.forEach(drawBoard)
  chart()
}
function pause() {
  playing=false;cancelAnimationFrame(raf)
  $('play').classList.remove('playing')
  $('play').textContent=frame&&index===run.frames.length-1?'重播':'播放'
}
function seek(t) {
  index=nearest(t);time=run.frames[index].tick
  display();pause()
}
function advance(now) {
  if(!playing)return
  time=Math.min(end(run),time+speed*Math.min(250,now-at)/1000)
  at=now
  const next=nearest(time)
  if(next!==index){index=next;display()}
  if(time>=end(run))pause()
  else raf=requestAnimationFrame(advance)
}
function play(){
  if(playing){pause();return}
  if(index===run.frames.length-1)seek(1)
  $('play').textContent='暫停'
  $('play').classList.add('playing')
  playing=true;at=performance.now();raf=requestAnimationFrame(advance)
}
function eventList() {
  const types={cross:'首次越境',scout:'確認中立',enemy:'發現領主',firstHarvest:'中立首採',firstReturn:'首趟運回',rcl2:'RCL 2',rcl3:'RCL 3'}
  const reset=by('button','回到開局')
  reset.dataset.tick=run.frames[0].tick;reset.onclick=()=>seek(1)
  $('events').replaceChildren()
  for(const [i,p] of run.players.entries()) {
    const line=by('div',null,'eventrow '+sides[i])
    line.append(by('strong',team[i]))
    for(const [key,tick] of Object.entries(p.milestones).sort((a,b)=>a[1]-b[1])){
      if(!types[key]||!tick||(!race()&&key==='scout'))continue
      const btn=by('button',types[key])
      btn.append(by('em','T'+tick));btn.dataset.tick=run.frames[nearest(tick)].tick
      btn.onclick=()=>seek(tick)
      line.append(btn)
    }
    $('events').append(line)
  }
  const links=by('div',null,'eventrow')
  links.append(reset)
  if(race())(run.contest||[]).forEach((c,i)=>{
    if(!c.first)return
    const b=by('button','礦 '+(i+1)+' 首次同採 · T'+c.first)
    b.dataset.tick=c.first;b.onclick=()=>seek(c.first)
    links.append(b)
  })
  $('events').append(links)
}
function table(){
  $('results').replaceChildren(...runs.map(r=>{
    const tr=by('tr',null,r===run?'active':'')
    const name=by('td'),select=by('button',String(r.seed))
    select.onclick=()=>choose(r)
    name.append(select)
    tr.append(name)
    completion(r).forEach((tick,i)=>{
      const cell=by('td',null,sides[i])
      if(!tick)cell.textContent='未達標'
      else{
        const b=by('button','T'+tick)
        b.onclick=()=>choose(r,tick)
        cell.append(b)
      }
      tr.append(cell)
    })
    const [winner]=result(r),[a,b]=completion(r)
    tr.append(by('td',winner<0?a?'平手':'未達標':team[winner]+(a&&b?' +'+fmt(Math.abs(a-b)):'先達標'),sides[winner]))
    return tr
  }))
  const groups=new Map()
  run.players.forEach((player,i)=>{
    for(const [,body,cost] of player.bodies){
      const parts=body.split(' ').sort(),key=parts.join(' ')
      if(!groups.has(key)){
        const title=['work','carry','move'].filter(k=>parts.includes(k)).map(k=>parts.filter(v=>v===k).length+' '+k.toUpperCase()).join(' · ')
        groups.set(key,[title,cost,0,0])
      }
      groups.get(key)[i+2]++
    }
  })
  $('bodies').replaceChildren(...[...groups.values()].sort((a,b)=>a[1]-b[1]).map(group=>{
    const tr=by('tr')
    group.forEach((value,i)=>tr.append(by('td',value,sides[i-2])))
    return tr
  }))
}
function switchView(name) {
  view=name
  $('rooms').dataset.view=view
  document.querySelectorAll('#views button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===view))
  $('inspect').textContent='點選地圖可查看座標和能源。足跡與工人使用所屬玩家的顏色。'
  if(frame)boards.forEach(drawBoard)
}
function choose(r,tick=end(r)) {
  if(!r)return
  pause();run=r;frame=null
  document.body.classList.toggle('three',race())
  $('seed').value=String(run.seed)
  $('seek').max=end(run)
  document.querySelectorAll('[data-mode]').forEach(b=>{
    b.setAttribute('aria-pressed',b.dataset.mode===run.kind)
    b.disabled=!runs.some(r=>r.kind===b.dataset.mode)
  })
  $('method').textContent=race()?
    '兩隊都能進入中間的中立房間。兩座礦各自補充能源，先採走的份額會影響對手能採到的餘量。只有同一 tick 在同座礦出現雙方採礦紀錄，才計為同時開採。':
    '偵察兵越過邊界，看見鄰房控制器已有主人後，隊伍便專心開發自己的房間。'
  $('contest').hidden=!race()
  $('roadKey').hidden=!r.frames.some(f=>f.rooms.some(room=>room.structures?.some(s=>s[2]==='road')))
  document.querySelector('[data-view=middle]').hidden=!race()
  for(const key of ['remoteHarvest','returned']) {
    const option=metric.querySelector('[value='+key+']')
    option.disabled=option.hidden=!race()
    if(!race()&&metric.value===key)metric.value='upgrades'
  }
  boards=r.rooms.map((name,j)=>{
    const owner=r.players.findIndex(p=>p.room===j)
    const canvas=$(sides[owner]||'middle')
    const b={canvas,j,owner}
    canvas.onpointermove=e=>locate(b,e)
    canvas.onclick=e=>locate(b,e)
    return b
  })
  eventList();table();switchView('both');seek(tick)
  history.replaceState(null,'','#'+r.seed)
}
$('content').hidden=false;$('loading').hidden=true
$('seed').disabled=false
for (const r of runs) $('seed').append(new Option(String(r.seed),String(r.seed)))
$('seed').onchange=()=>choose(runs.find(r=>String(r.seed)===$('seed').value))
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>choose(runs.find(r=>r.kind===b.dataset.mode)))
document.querySelectorAll('#views button').forEach(b=>b.onclick=()=>switchView(b.dataset.view))
$('seek').oninput=e=>seek(+e.target.value)
$('play').onclick=play
$('speed').onchange=e=>speed=+e.target.value
$('trails').onchange=$('labels').onchange=()=>boards.forEach(drawBoard)
metric.onchange=chart
plot.onclick=e=>{
  const [left,w]=curveBounds
  seek((e.clientX-plot.getBoundingClientRect().left-left)/w*end(run))
}
document.addEventListener('keydown',e=>{
  if(e.target.closest('input,select,button,summary,a')||e.altKey||e.ctrlKey||e.metaKey)return
  if(e.code==='Space'){e.preventDefault();play()}
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    e.preventDefault()
    seek(run.frames[Math.max(0,Math.min(run.frames.length-1,index+(e.key==='ArrowRight'?1:-1)))].tick)
  }
})
window.addEventListener('resize',()=>{if(frame){boards.forEach(drawBoard);chart()}})
const linked=runs.find(r=>String(r.seed)===location.hash.slice(1)||r.kind===location.hash.slice(1))
choose(linked||runs.find(r=>r.kind==='competition')||runs[0])
})()
