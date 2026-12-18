;(()=>{
'use strict'
const $=id=>document.getElementById(id)
const raw=window.V9?.runs||[]
const idOf=r=>String(r.id??r.seed)
const rule=r=>r.mode==='open'?'自由選址':'指定中央'
const seeds=[...new Set(raw.map(r=>r.seed))]
const pairs=seeds.map(seed=>({
  seed,
  open:raw.find(r=>r.seed===seed&&r.mode==='open'),
  center:raw.find(r=>r.seed===seed&&r.mode==='center')
}))
const runs=pairs.flatMap(p=>[p.open,p.center].filter(Boolean))
const byID=new Map(runs.map(r=>[idOf(r),r]))
const local=location.protocol==='file:'||['127.0.0.1','localhost','[::1]'].includes(location.hostname)
const recover=local?' 請在 repo 根目錄執行 node experiments/v9/restore.cjs，再重新整理。':''
if (!runs.length) {
  $('loading').textContent='無法載入回放資料，請稍後重新整理。'+recover
  return
}
const fmt=n=>n==null?'—':n.toLocaleString('en-US')
const sides=['west','east'], team=['西北','東南'], color=['#58e6d0','#ff856d']
const cards=sides.map(k=>document.querySelector('article.'+k))
const by=(tag,txt,cls)=>{
  const e=document.createElement(tag)
  if (cls) e.className=cls
  if (txt!=null) e.textContent=txt
  return e
}
const end=r=>r.end||r.frames.at(-1).tick
const completion=r=>r.players.map(p=>p.milestones.rcl5||null)
function result(r) {
  const [a,b]=completion(r)
  if (!a&&!b) return [-1,'雙方皆未達標','已記錄至 T'+end(r)]
  if (a===b) return [-1,'同時達標','T'+a]
  const i=!b||a&&a<b?0:1
  return [i,team[i]+'先達 RCL 5 · T'+(i?b:a),a&&b?'領先 '+fmt(Math.abs(a-b))+' tick':team[1-i]+'在 T'+end(r)+' 尚未達標']
}
let run,frame,index=0,boards=[],speed=1000,time=0,playing=false,raf=0,at=0,view='all',focus=4,pin
const shared=()=>run.players[0].target===run.players[1].target
const targets=()=>[...new Set(run.players.map(p=>p.target))]
const controller=j=>boards[j].owner>=0?boards[j].owner:frame.rooms[j].holder
const unowned='#c3d4e6'
const structureNames={road:'道路',extension:'擴充建築',roadSite:'道路工地',extensionSite:'擴充工地'}
const siteValue=([,,kind,,value])=>kind==='road'?fmt(value)+' HP':kind==='extension'?'能源 '+fmt(value):value+'%'
const button=(txt,fn,key)=>{
  const e=by('button',txt)
  e.type='button';e.onclick=fn
  if(key)e.dataset.event=key
  return e
}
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
  const wall=(x,y)=>x<0||y<0||x>49||y>49||(Number(terrain[x+50*y])&1)
  g.fillStyle='#0c1924';g.fillRect(0,0,w,w)
  g.fillStyle='#1b2a37'
  for(let i=0;i<50;i++){
    g.fillRect(s*i,0,.42,w);g.fillRect(0,s*i,w,.42)
  }
  const objects=[run.controllers[j],...run.coords[j]]
  for(let y=0;y<50;y++) for(let x=0;x<50;x++){
    const a=x*s,b=y*s,tile=terrain[x+y*50],k=x*123+y*713+x*y*73
    if(Number(tile)&1) {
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
    } else if(x===0||x===49||y===0||y===49) {
      g.fillStyle='#436579';g.fillRect(a,b,s+.2,s+.2)
      g.fillStyle='#a3ccdb'
      if(x===0||x===49)g.fillRect(a+(x===0?0:s*.82),b,s*.18,s+.2)
      else g.fillRect(a,b+(y===0?0:s*.82),s+.2,s*.18)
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
function footprints(g,room,s){
  if(!$('trails').checked)return
  const paint=[new Path2D(),new Path2D()]
  for(const [x,y,u,v,i] of room.trails){
    const path=paint[i]
    path.moveTo((x+.5)*s,(y+.5)*s);path.lineTo((u+.5)*s,(v+.5)*s)
  }
  g.lineCap='round'
  paint.forEach((path,i)=>{
    g.strokeStyle=color[i];g.lineWidth=Math.max(1.25,s*.25)
    g.globalAlpha=.82;g.stroke(path)
  })
  g.globalAlpha=1
}
function buildings(g,room,s){
  const roads=new Set(room.structures.filter(o=>o[2]==='road').map(([x,y])=>y*50+x))
  const c=v=>(v+.5)*s
  g.save();g.lineCap='round'
  // Only connect completed, adjacent road tiles. Sites remain hollow.
  g.strokeStyle='#efb54a';g.lineWidth=Math.max(1.5,s*.58)
  g.beginPath()
  for(const cell of roads){
    const x=cell%50,y=Math.floor(cell/50)
    for(const [a,b] of [[1,0],[0,1],[1,1],[-1,1]]){
      if(x+a<0||x+a>=50||!roads.has((y+b)*50+x+a))continue
      g.moveTo(c(x),c(y));g.lineTo(c(x+a),c(y+b))
    }
  }
  g.stroke()
  for(const [x,y,kind,owner,n] of room.structures){
    const tone=color[owner]||unowned
    if(kind==='road'){
      g.fillStyle='#efb54a';g.fillRect(c(x)-s*.384,c(y)-s*.384,s*.768,s*.768)
    }else if(kind==='extension'){
      circle(g,c(x),c(y),s*.47,n?'#dcecff':'#152533',tone,Math.min(2,s*.16))
      circle(g,c(x),c(y),s*.22,tone)
    }else{
      g.strokeStyle=tone;g.lineWidth=1.3;g.setLineDash([2,2])
      g.strokeRect(s*x,s*y,s,s);g.setLineDash([])
      g.fillStyle=tone;g.fillRect(s*x,s*(y+.73),s*n/100,s*.27)
    }
  }
  g.restore()
}
function drawBoard(b) {
  const {canvas,j,owner}=b, w=canvas.clientWidth||(view==='single'&&b!==lens?Math.round($('focus').clientWidth/3):0)
  if(!w)return
  if(!b.layer||b.w!==w||b.ratio!==window.devicePixelRatio)ground(b,w)
  const g=fit(canvas,w,w),s=w/50, c=v=>(v+.5)*s, r=Math.max(3,s)
  const room=frame.rooms[j],tone=color[controller(j)]||unowned
  // Start each frame with the same state, including after a layer toggle.
  g.lineCap='round'
  g.clearRect(0,0,w,w)
  g.drawImage(b.layer,0,0,w,w)
  buildings(g,room,s)
  for(const [x,y,n] of room.piles) circle(g,c(x),c(y),Math.min(.45,.19+n/500)*r,null,'#dcd5fb',1)
  footprints(g,room,s)
  canvas.dataset.segments=$('trails').checked?room.trails.length:0
  canvas.dataset.holder=controller(j)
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
  flag(ctrl,owner>=0?'控制器':room.holder<0?'中立':team[room.holder]+'預約',tone)
  for(const [name,x,y,energy,i] of room.dots) {
    const a=c(x),d=c(y),t=color[i]
    const scout=name.startsWith('s-')
    circle(g,a,d,Math.max(1.5,r*.49),t,'#07141d',Math.min(1,r*.14))
    if(energy>0)circle(g,a,d,Math.max(.65,r*.21),'white')
    if(scout){
      g.setLineDash([3,2]);circle(g,a,d,r*1.2,null,t,1.3);g.setLineDash([])
    }
  }
  if(pin?.j===j){
    const a=c(pin.x),d=c(pin.y)
    circle(g,a,d,Math.max(s*1.4,5),null,'white',1.5)
  }
  if(!$('labels').checked||w<170)return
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
const lens={canvas:$('focus')}
function controlText(j){
  const b=boards[j],room=frame.rooms[j]
  if(b.owner>=0)return team[b.owner]+' · RCL '+frame.scores[b.owner].rcl
  return room.holder>=0?team[room.holder]+'預約 · '+fmt(room.reservation)+' tick':'未預約'
}
function inspect(){
  if(!pin){
    const room=frame.rooms[focus]
    const counts=[0,1].map(i=>room.dots.filter(d=>d[4]===i).length)
    $('inspect').textContent='在場西北 '+counts[0]+' 隻、東南 '+counts[1]+' 隻。點選格子查看物件。'
    return
  }
  const {j,x,y}=pin,b=boards[j],room=frame.rooms[j],items=[run.rooms[j]+' ('+x+', '+y+')']
  const match=([a,d])=>x===a&&y===d
  const k=run.coords[j].findIndex(match)
  if(k>=0)items.push('礦 '+(k+1)+' 剩餘 '+fmt(room.sources[k]))
  else if(match(run.controllers[j]))items.push('控制器 '+controlText(j))
  else if(b.owner>=0&&match(run.players[b.owner].spawn))items.push('基地能源 '+fmt(frame.scores[b.owner].bank))
  else items.push(['平原','岩壁','沼澤','岩壁'][run.terrain[j][x+y*50]])
  for(const [name,a,d,n,i] of room.dots)if(x===a&&y===d)items.push(team[i]+' '+name+' 攜帶 '+n)
  for(const [a,d,n] of room.piles)if(x===a&&y===d)items.push('地面能源 '+n)
  for(const structure of room.structures)if(match(structure)){
    const [,,kind,owner]=structure
    items.push((team[owner]||'')+structureNames[kind]+' '+siteValue(structure))
  }
  $('inspect').textContent=items.join('　')
}
function drawMaps(){
  for(const b of boards){
    const {j,element,tag}=b,holder=controller(j)
    element.setAttribute('aria-pressed',j===focus)
    if(holder>=0)element.style.setProperty('--tone',color[holder])
    else element.style.removeProperty('--tone')
    tag.textContent=b.owner>=0?team[b.owner]+'基地':holder>=0?team[holder]+'預約':b.goal
    drawBoard(b)
  }
  if(lens.j!==focus){lens.j=focus;lens.owner=boards[focus].owner;lens.layer=null}
  if(view==='all')drawBoard(lens)
  else if(lens.canvas.clientWidth){
    const w=lens.canvas.clientWidth,g=fit(lens.canvas,w,w),u=w/3
    g.fillStyle='#293744';g.fillRect(0,0,w,w)
    for(const b of boards){
      const x=b.j%3*u,y=Math.floor(b.j/3)*u
      g.drawImage(b.canvas,x+1,y+1,u-2,u-2)
      if(b.j===focus){g.strokeStyle='#dfedff';g.lineWidth=2;g.strokeRect(x+1,y+1,u-2,u-2)}
    }
  }
  $('control').textContent=controlText(focus)
  $('control').className=sides[controller(focus)]||''
  $('focusSel').value=focus
  for(const b of $('shortcuts').children)b.setAttribute('aria-pressed',+b.dataset.room===focus)
  inspect()
}
function focusRoom(j,point){
  focus=j
  pin=point?{j,x:point[0],y:point[1]}:null
  drawMaps()
}
function tile(e,canvas){
  const rect=canvas.getBoundingClientRect()
  return [e.clientX-rect.left,e.clientY-rect.top].map(n=>Math.min(49,Math.max(0,Math.floor(50*n/rect.width))))
}
function switchView(name){
  view=name
  $('rooms').dataset.view=view
  for(const b of $('views').children)b.setAttribute('aria-pressed',b.dataset.view===name)
  lens.canvas.setAttribute('aria-label',view==='all'?'放大地圖，點選格子可查看內容':'九房縮圖，點選切換房間')
  if(frame)drawMaps()
}
function mapSetup(){
  focus=run.players[0].target
  pin=null;lens.layer=null;lens.j=-1
  $('rooms').replaceChildren();$('focusSel').replaceChildren();$('shortcuts').replaceChildren()
  boards=run.rooms.map((name,j)=>{
    const owner=run.players.findIndex(p=>p.room===j)
    const which=run.players.findIndex(p=>p.target===j)
    const goal=which<0?'':shared()?'共同目標':team[which]+'遠礦'
    const descriptor=owner>=0?team[owner]+'基地':goal
    const canvas=by('canvas'),tag=by('small')
    const element=button('',e=>focusRoom(j,view==='single'&&e.detail?tile(e,canvas):null))
    element.dataset.room=j
    element.setAttribute('aria-label',name+' '+descriptor)
    canvas.setAttribute('aria-label',name+' 實測地圖')
    element.append(canvas,by('strong',name),tag)
    $('rooms').append(element)
    $('focusSel').append(new Option(name+(descriptor?' · '+descriptor:''),j))
    return {j,owner,canvas,element,tag,goal}
  })
  for(const [j,name,i] of [[run.players[0].room,'西北基地',0],[run.players[0].target,'西北遠礦',0],[4,'中心',-1],[run.players[1].target,'東南遠礦',1],[run.players[1].room,'東南基地',1]]){
    if([...$('shortcuts').children].some(b=>+b.dataset.room===j))continue
    const common=shared()&&targets().includes(j)
    const b=button(common?'共同目標':name,()=>focusRoom(j))
    b.className=common?'':sides[i]||''
    b.dataset.room=j;$('shortcuts').append(b)
  }
}
function bars(root,a,b) {
  const [left,right]=root.querySelectorAll('i')
  left.style.width=(a+b?100*a/(a+b):0)+'%'
  right.style.width=(a+b?100*b/(a+b):0)+'%'
}
function choices(){
  const table=by('table'),head=by('tr')
  for(const label of ['玩家','目標房','礦 1','礦 2','評分'])head.append(by('th',label))
  table.createTHead().append(head)
  const body=table.createTBody()
  run.players.forEach((p,i)=>{
    for(const opt of p.options){
      const selected=opt.room===p.target
      const row=by('tr',null,(selected?'picked ':'')+sides[i])
      const cell=by('td'),link=button(run.rooms[opt.room],()=>goToRoom(opt.room))
      cell.append(link);row.append(by('th',team[i]+(selected?' ✓':''),sides[i]),cell)
      for(const n of [...opt.steps,opt.score])row.append(by('td',fmt(n)))
      body.append(row)
    }
  })
  $('choices').replaceChildren(table,by('p','✓ 為本場目標。礦 1、2 欄為從基地到礦旁的規劃步數。點房名可定位。','fine'))
}
function contest(){
  const scores=frame.scores
  for(const stamp of document.querySelectorAll('.stamp'))stamp.textContent='T'+fmt(frame.tick)
  document.querySelectorAll('.ore>div').forEach((el,k)=>{
    const values=shared()?scores.map(s=>s['mine'+k]):[scores[k].mine0,scores[k].mine1]
    const home=run.players[k].target
    el.querySelector('h3').textContent=shared()?'礦點 '+(k+1)+' ('+run.coords[home][k].join(', ')+')':team[k]+' · '+run.rooms[home]
    bars(el,...values)
    el.querySelectorAll('i').forEach((e,i)=>{e.style.background=shared()?'':color[k]+(i?'86':'')})
    el.querySelector('p').replaceChildren(...values.map((n,i)=>by('span',(shared()?team[i]:'礦 '+(i+1))+' '+fmt(n),sides[shared()?i:k])))
  })
  $('freight').replaceChildren(...scores.map((s,i)=>{
    const el=by('div',null,sides[i]),at=run.players[i].milestones.firstHarvest
    const first=at&&at<=frame.tick?'T'+fmt(at)+' 開採':'尚未開採'
    el.append(by('strong',team[i]+' · '+first),by('span','採得 '+fmt(s.remoteHarvest)),by('span','運回 '+fmt(s.returned)),by('span',fmt(s.trips)+' 趟'))
    return el
  }))
  const encounters=shared()?(run.contest||[]).flatMap(({first,ticks},i)=>first&&first<=frame.tick?
    ['礦 '+(i+1)+' 首次同採 T'+fmt(first)+(frame.tick===end(run)?'，全場 '+fmt(ticks)+' tick':'')]:[]):[]
  const same=shared()?(encounters.length?encounters.join('。')+'。':'目前尚無同一 tick 採同一座礦的紀錄。'):''
  $('contact').textContent=same+'運回量僅計工人回到主房時帶回的新增能源。'
}
const statistics=[['roads','道路格數'],['extensions','擴充建築'],['stored','擴充儲能'],['build','累計建設點數'],['reserveTicks','累計預約 tick']]
const buildCells=statistics.map(([key,name])=>{
  const row=by('tr'),cells=sides.map(s=>by('td',null,s))
  row.append(by('th',name),...cells);$('build').append(row)
  return {key,cells}
})
function goToRoom(j,point){
  focusRoom(j,point)
  const el=view==='single'?$('rooms'):$('focus')
  el.scrollIntoView({block:'center'})
}
function sites(){
  if(!$('worksites').open||!frame)return
  const list=[]
  frame.rooms.forEach((room,j)=>{
    for(const o of room.structures){
      const [x,y,kind,owner]=o
      const el=button(run.rooms[j]+' ('+x+','+y+') '+structureNames[kind]+' · '+siteValue(o),()=>goToRoom(j,[x,y]))
      el.className=sides[owner]||'';el.dataset.kind=kind
      el.setAttribute('aria-pressed',pin?.j===j&&pin.x===x&&pin.y===y)
      list.push(el)
    }
  })
  $('sites').replaceChildren(...(list.length?list:[by('p','此時尚無道路、擴充建築或工地。','fine')]))
}
function construction(){
  $('reserve').replaceChildren(...targets().map(j=>{
    const room=frame.rooms[j],el=by('div',null,sides[room.holder])
    el.append(by('strong',run.rooms[j]+' · 控制器'),by('span',controlText(j)))
    return el
  }))
  for(const {key,cells} of buildCells)frame.scores.forEach((s,i)=>cells[i].textContent=fmt(s[key]))
  sites()
}
function updateScore(){
  const scores=frame.scores
  scores.forEach((s,i)=>{
    const el=cards[i],pct=Math.min(100,100*s.upgrades/585200)
    el.querySelector('.code').textContent=run.rooms[run.players[i].room]
    el.querySelector('.rcl').textContent='RCL '+s.rcl+' · '+(pct>=100?100:Math.floor(pct))+'%'
    el.querySelector('.bar i').style.width=pct+'%'
    el.querySelectorAll('.numbers b').forEach((b,j)=>b.textContent=fmt([s.upgrades,s.harvested,s.alive][j]))
  })
  let summary
  if(frame.tick===end(run)&&end(run)<run.limit&&!completion(run).every(Boolean))summary=[-1,'預覽進度','T'+frame.tick]
  else if(frame.tick===end(run))summary=result(run)
  else if(scores.some(s=>s.rcl>=5))summary=[...result(run).slice(0,2),'']
  else{
    const diff=scores[0].upgrades-scores[1].upgrades
    summary=diff?[diff>0?0:1,team[diff>0?0:1]+'暫時領先',fmt(Math.abs(diff))+' 升級點']:[-1,'雙方升級進度相同','']
  }
  $('result').replaceChildren(by('strong',summary[1],sides[summary[0]]),by('span',summary[2]))
  contest();construction()
}
const plot=$('plot'),metric=$('metric')
let curve
function chart(){
  if(!frame)return
  const w=plot.clientWidth,h=plot.clientHeight
  if(!w||!h)return
  const k=metric.value,max=end(run)
  const peak=Math.max(1,...run.frames.flatMap(f=>f.scores.map(s=>s[k])))
  const left=peak>800000?66:55,top=11,bottom=h-24,width=w-left-23
  const x=t=>left+width*t/max
  const unit=10**Math.floor(Math.log10(peak/4))
  const step=Math.max(1,Math.ceil(peak/(2*unit))*unit/2)
  const y=n=>bottom-(bottom-top)*n/(step*4)
  const layer=document.createElement('canvas'),g=fit(layer,w,h)
  g.font='11px Consolas,monospace';g.textBaseline='middle'
  for(let i=0;i<=4;i++){
    const v=step*i,row=y(v)
    g.fillStyle='#293b4d';g.fillRect(left,row,width,1)
    g.textAlign='right';g.fillStyle='#a3b9cc';g.fillText(fmt(v),left-7,row)
  }
  const parts=Math.min(10,Math.max(3,Math.floor(width/72)))
  g.textAlign='center'
  for(let j=0;j<=parts;j++){
    const v=Math.round(max*j/parts)
    g.fillText(fmt(v),x(v),h-9)
  }
  color.forEach((v,i)=>{
    g.strokeStyle=v;g.lineWidth=2.1;g.beginPath()
    run.frames.forEach((f,j)=>g[j?'lineTo':'moveTo'](x(f.tick),y(f.scores[i][k])))
    g.stroke()
  })
  curve={layer,w,h,x,y,top,bottom,left,width,k}
  $('plotNote').textContent='點曲線跳到最接近的實測畫面。'+(k==='upgrades'?'進度條以升至 RCL 5 所需的 585,200 點為目標，達標後仍可累積點數。':'')
  cursor()
}
function cursor(){
  if(!curve)return
  const {layer,w,h,x,y,top,bottom,k}=curve,g=fit(plot,w,h)
  g.clearRect(0,0,w,h);g.drawImage(layer,0,0,w,h)
  const a=x(frame.tick)
  g.fillStyle='#dceafa9c';g.fillRect(a,top,1,bottom-top)
  color.forEach((v,i)=>circle(g,a,y(frame.scores[i][k]),4,v,'#142131'))
  $('totals').replaceChildren(...frame.scores.map((s,i)=>by('span',team[i]+' '+fmt(s[k]),sides[i])),by('span','T'+fmt(frame.tick)))
}
function display(){
  frame=run.frames[index]
  $('clock').textContent='T'+frame.tick+' / '+end(run)
  $('seek').value=frame.tick
  $('seek').setAttribute('aria-valuetext','第 '+frame.tick+' tick')
  for(const b of document.querySelectorAll('#events button,#quick button'))b.setAttribute('aria-pressed',Number(b.dataset.tick)===frame.tick)
  updateScore();drawMaps();cursor()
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
function jump(text,tick,key,player,detail=false){
  const b=button(text,()=>{
    seek(tick)
    if(detail)$('arena').scrollIntoView({block:'start'})
  },key)
  b.dataset.tick=run.frames[nearest(tick)].tick
  if(detail)b.append(by('em','T'+tick))
  if(player!=null)b.dataset.player=player
  b.title=text+' · T'+tick
  return b
}
const types={cross:'首次越境',scout:'完成偵察',dispatch:'派出礦工',firstHarvest:'遠礦首採',firstReturn:'首趟運回',
  firstRoad:'首段路',firstExtension:'首座擴充',claimSpawn:'孵化預約者',reserved:'首次預約',rcl2:'RCL 2',rcl3:'RCL 3',rcl4:'RCL 4',rcl5:'RCL 5'}
function eventList(){
  const events=$('events'),quick=$('quick')
  events.replaceChildren()
  quick.replaceChildren(jump('開局',run.frames[0].tick,'start'))
  run.players.forEach((p,i)=>{
    const line=by('div',null,'eventrow '+sides[i])
    line.append(by('strong',team[i]))
    for(const [key,tick] of Object.entries(p.milestones).sort((a,b)=>a[1]-b[1])){
      if(types[key]&&tick)line.append(jump(types[key],tick,key,i,true))
    }
    events.append(line)
  })
  const entries=[]
  for(const key of ['firstHarvest','firstReturn','firstRoad','firstExtension','reserved','rcl5']){
    const ticks=run.players.map(p=>p.milestones[key]).filter(Boolean)
    if(ticks.length)entries.push({key,tick:Math.min(...ticks),name:types[key]})
  }
  if(shared())(run.contest||[]).forEach((c,i)=>{
    if(c.first)entries.push({key:'mine'+i,tick:c.first,name:'礦 '+(i+1)+' 首次同採'})
  })
  for(const {name,tick,key} of entries.sort((a,b)=>a.tick-b.tick))quick.append(jump(name,tick,key))
  quick.append(jump(end(run)===run.limit||completion(run).every(Boolean)?'完賽':'末筆',end(run),'finish'))
}
function table(){
  const wins=[0,0]
  $('results').replaceChildren(...runs.map(r=>{
    const tr=by('tr'),name=by('td')
    tr.dataset.id=idOf(r)
    name.append(button(String(r.seed),()=>request(r,null,true)),by('small',rule(r)))
    tr.append(name)
    completion(r).forEach((tick,i)=>{
      const cell=by('td',null,sides[i])
      if(!tick)cell.textContent=end(r)<r.limit?'—':'未達標'
      else{
        const b=button('T'+tick,()=>request(r,tick,true))
        b.dataset.tick=tick;cell.append(b)
      }
      tr.append(cell)
    })
    const [winner]=result(r),[a,b]=completion(r)
    const preview=end(r)<r.limit&&!(a&&b)
    if(winner>=0&&!preview)wins[winner]++
    tr.append(by('td',preview?'預覽中':winner<0?a?'平手':'未達標':team[winner]+(a&&b?' 快 '+fmt(Math.abs(a-b)):'先達標'),sides[winner]))
    return tr
  }))
  $('record').textContent=(runs.some(r=>end(r)<r.limit&&!completion(r).every(Boolean))?'預覽中，結束前不計勝負。':'')+'共 '+seeds.length+' 張地圖、'+runs.length+' 場。西北 '+wins[0]+' 勝，東南 '+wins[1]+' 勝。'
  $('summary').hidden=false
}
function compare(){
  const both=pairs.filter(p=>p.open&&p.center)
  $('comparison').hidden=$('diffLink').hidden=!both.length
  const unmatched=pairs.filter(p=>!p.open||!p.center).map(p=>p.seed)
  const done=both.filter(({open,center})=>[...completion(open),...completion(center)].every(Boolean))
  $('diffSummary').hidden=!done.length
  if(done.length){
    const change=done.flatMap(({open,center})=>completion(center).map((t,i)=>t-completion(open)[i]))
    const mean=change.reduce((n,d)=>n+d,0)/change.length
    let held=0,won=0
    for(const {center} of done){
      const [a,b]=center.players.map(p=>p.milestones.reserved||Infinity)
      if(a===b)continue
      held++
      if(result(center)[0]===(a<b?0:1))won++
    }
    $('diffSummary').textContent=change.length+' 組同起點對照中，'+change.filter(d=>d>0).length+' 組採自由選址較快。'+
      (mean?'平均'+(mean>0?'早 ':'晚 ')+fmt(Math.round(Math.abs(mean)))+' tick 到 RCL 5。':'平均時間相同。')+
      (held?'指定中央且有預約先後的 '+held+' 場中，先預約的一方贏了 '+won+' 場。':'')
  }
  $('diffRows').replaceChildren(...both.map(({open,center})=>{
    const row=by('tr'),name=by('td')
    row.dataset.id=idOf(open)
    name.append(button(String(open.seed),()=>request(open,null,true)))
    row.append(name)
    for(const i of [0,1]){
      const a=completion(open)[i],b=completion(center)[i]
      const delta=b-a
      const cell=by('td')
      if(!a||!b){
        cell.textContent=(!a&&end(open)<open.limit)||(!b&&end(center)<center.limit)?'尚未完賽':'未達標'
      }else{
        cell.textContent=delta===0?'同時':(delta>0?'早 ':'晚 ')+fmt(Math.abs(delta))
        if(delta)cell.className=delta>0?'faster':'slower'
      }
      cell.append(by('small',(a?'T'+a:'—')+' / '+(b?'T'+b:'—')))
      row.append(cell)
    }
    return row
  }))
  $('diffNote').textContent='小字時間依序為自由選址 / 指定中央。點種子看自由選址回放。'+
    (unmatched.length?'種子 '+unmatched.join('、')+' 目前只有一種規則，未列入同圖比較。':'')
}
function policy(r){
  const pair=pairs.find(p=>p.seed===r.seed)
  $('policy').hidden=false
  $('seed').value=idOf(r)
  for(const btn of $('modes').children){
    const choice=pair[btn.dataset.mode]
    btn.setAttribute('aria-pressed',btn.dataset.mode===r.mode)
    btn.disabled=!choice
    btn.dataset.id=choice?idOf(choice):''
  }
  $('modeNote').textContent=(r.mode==='open'?'兩家各自評估兩個鄰房與中央房，選一處採礦。':'兩家都前往中央房 W2N2，競爭同一對礦點。')+
    (pair.open&&pair.center?'切換時會對齊最接近的實測時間。':'此圖只有'+rule(r)+'。')
}
function preview(r){
  let best=0,score=-1
  const goals=targets()
  for(const f of r.frames){
    const traffic=goals.reduce((n,j)=>n+f.rooms[j].trails.length,0)
    const activity=f.rooms.reduce((n,room)=>n+room.trails.length,0)
    const value=activity+traffic*1.5+f.scores.reduce((n,s)=>n+Math.min(20,s.roads)+Math.min(10,s.extensions),0)+
      (goals.some(j=>f.rooms[j].holder>=0)?60:0)
    if(value>score){best=f.tick;score=value}
  }
  return best
}
function choose(r,tick){
  pause();run=r;frame=null;curve=null
  policy(run)
  $('seek').min=run.frames[0].tick;$('seek').max=end(run)
  $('content').hidden=false;$('loading').hidden=true;$('retry').hidden=true
  for(const row of $('results').children)row.classList.toggle('active',row.dataset.id===idOf(r))
  for(const row of $('diffRows').children)row.classList.toggle('active',byID.get(row.dataset.id).seed===r.seed)
  const mode=rule(r)
  $('scenario').textContent=shared()?'共採 '+r.rooms[r.players[0].target]:'各自採礦 '+targets().map(j=>r.rooms[j]).join(' / ')
  $('match').textContent=mode+' · '+(shared()?'兩家都以 '+r.rooms[r.players[0].target]+' 為目標，同一座礦的餘量由雙方共享。':
    '西北選 '+r.rooms[r.players[0].target]+'，東南選 '+r.rooms[r.players[1].target]+'。雙方分開採礦，沒有競爭同一座礦。')
  mapSetup();choices();eventList();switchView('all')
  seek(tick||preview(r));chart()
  if(location.protocol!=='file:')history.replaceState(null,'','#'+idOf(r))
}
let pending
function fail(id,error){
  if(!pending||String(id)!==idOf(pending.record))return
  clearTimeout(pending.timer)
  pending.script.remove()
  const {record,tick,scroll}=pending
  pending=null
  $('content').hidden=true;$('loading').hidden=false
  $('loading').textContent='種子 '+record.seed+' · '+rule(record)+' 載入失敗。請確認網路連線，使用支援解壓縮的瀏覽器再試一次。'+recover
  $('retry').hidden=false;$('retry').onclick=()=>request(record,tick,scroll)
  if(error)console.warn('Replay unavailable',error)
}
window.V9ReplayError=fail
window.V9Replay=r=>{
  if(!pending||idOf(r)!==idOf(pending.record))return
  const job=pending
  clearTimeout(job.timer)
  job.script.remove()
  try{
    if(!r.frames?.length||r.rooms?.length!==9)throw Error('Invalid replay')
    choose({...job.record,...r},job.tick)
    pending=null
  }catch(e){fail(idOf(r),e);throw e}
}
function request(record,tick,scroll=false){
  if(!record)return
  if(pending){clearTimeout(pending.timer);pending.script.remove();pending=null}
  pause()
  policy(record)
  if(scroll)document.querySelector('.intro').scrollIntoView({block:'start'})
  if(run&&idOf(run)===idOf(record)){
    choose(run,tick);return
  }
  $('content').hidden=true;$('retry').hidden=true;$('loading').hidden=false
  $('loading').textContent='正在下載種子 '+record.seed+' 的九房回放…'
  const script=document.createElement('script')
  const job={record,tick,script,scroll}
  pending=job
  job.timer=setTimeout(()=>{if(job===pending)fail(idOf(record))},90000)
  script.src='replay-'+idOf(record)+'.js'
  script.onerror=()=>{if(job===pending)fail(idOf(record))}
  script.onload=()=>{if(job===pending)$('loading').textContent='正在解壓縮種子 '+record.seed+' 的回放…'}
  document.head.append(script)
}
$('seed').disabled=false
for(const r of runs)$('seed').append(new Option(r.seed+' · '+(r.mode==='open'?'自由':'中央'),idOf(r)))
$('seed').onchange=()=>request(byID.get($('seed').value))
for(const btn of $('modes').children)btn.onclick=()=>{
  const other=byID.get(btn.dataset.id)
  if(!other||btn.getAttribute('aria-pressed')==='true')return
  const at=run?.seed===other.seed&&frame?frame.tick:null
  request(other,at)
}
window.addEventListener('hashchange',()=>{
  const linked=byID.get(location.hash.slice(1))
  if(linked&&(!run||idOf(linked)!==idOf(run)))request(linked)
})
for(const b of $('views').children)b.onclick=()=>switchView(b.dataset.view)
$('focusSel').onchange=e=>focusRoom(Number(e.target.value))
$('focus').onclick=e=>{
  const canvas=$('focus')
  if(view==='all')focusRoom(focus,tile(e,canvas))
  else focusRoom(Math.floor(e.offsetX*3/canvas.clientWidth)+3*Math.floor(e.offsetY*3/canvas.clientHeight))
}
$('seek').oninput=e=>seek(+e.target.value)
$('play').onclick=play
$('speed').onchange=e=>speed=+e.target.value
$('trails').onchange=$('labels').onchange=drawMaps
$('worksites').ontoggle=sites
metric.onchange=chart
plot.onclick=e=>{
  if(!curve)return
  seek((e.clientX-plot.getBoundingClientRect().left-curve.left)/curve.width*end(run))
}
document.addEventListener('keydown',e=>{
  if(!frame||pending||e.altKey||e.ctrlKey||e.metaKey)return
  if(!e.target.closest('input,select,button,summary,a')&&e.code==='Space'){e.preventDefault();play()}
  if(e.target!==$('seek')&&e.target.closest('input,select,button,summary,a'))return
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    e.preventDefault()
    seek(run.frames[Math.max(0,Math.min(run.frames.length-1,index+(e.key==='ArrowRight'?1:-1)))].tick)
  }
})
window.addEventListener('resize',()=>{if(frame&&!pending){drawMaps();chart()}})
table();compare()
request(byID.get(location.hash.slice(1))||runs.find(r=>r.mode==='open')||runs[0])
})()
