'use strict'
const $=id=>document.getElementById(id), fmt=n=>Number(n).toLocaleString('en-US')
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
 r.variant=info.variant
 r.sites=r.variant==='v10'?[]:(r.sites||[]).filter(s=>s?.kind==='hub')
 return r
}
const phases={watch:'觀察',ground:'落地接力',build:'決定施工',container:'容器上線'}
function sitesAt(r,f){
 if(r.variant!=='dynamic')return r.sites
 return f.scores.flatMap(({station:s},side)=>s?.site?[{...s.site,side,room:r.players[side].room,kind:'hub'}]:[])
}
function at(r,time){return r.frames.findLast(f=>f.tick<=time)||r.frames[0]}
function focusSite(site,side){
 const k=site?views.findIndex(v=>v.kind==='hub'&&v.side===side&&v.x===site.x&&v.y===site.y):-1
 $('view').value=k>=0?k:Math.max(0,views.findIndex(v=>!v.kind&&v.room===(side?8:0)))
}
function closestSite(side,time){
 const positions=pair.slice().sort((a,b)=>Number(b.variant==='dynamic')-Number(a.variant==='dynamic')).flatMap(o=>sitesAt(o,at(o,time)))
 return positions.find(s=>side==null||s.side===side)
}
function phaseSummary(r,f){
 const box=r.el.querySelector('.phase-summary')
 box.innerHTML=f.scores.map(({station:st},i)=>{
   const site=sitesAt(r,f).find(s=>s.side===i)
   const bin=site&&depot(f,site)
   const key=r.variant==='dynamic'?(st?.phase||'watch'):r.variant==='container'?(bin?.[4]===-1?'container':bin?'build':'planned'):r.variant
   const label=phases[key]||(key==='v10'?'原版':'規劃中')
   const loc=site?' ('+site.x+','+site.y+')':''
   const details=st?'建修 '+fmt(stationValue(st,'cost'))+'　取貨 '+fmt((st.picked||0)+(st.withdrawn||0)):'無站點統計'
   return '<section><strong class="'+(i?'east':'west')+'">'+sides[i]+'<span class="stage '+key+'">'+label+'</span></strong><small>'+loc+' '+details+'</small></section>'
 }).join('')
}
function addPhaseJumps(){
 const dyn=pair.find(o=>o.variant==='dynamic')
 const race=dyn||pair.find(o=>o.variant==='container')
 if(!race)return
 const events=[]
 for(const [side,log] of (race.logistics||[]).entries()){
   for(const event of log?.history||[])if(event.tick>0)events.push({...event,side})
   if(log?.firstOnline>0&&!events.some(e=>e.side===side&&e.phase==='container')){
     const frame=race.frames.find(f=>f.tick>=log.firstOnline)
     const site=frame&&sitesAt(race,frame).find(s=>s.side===side&&depot(frame,s)?.[4]===-1)
     events.push({side,site,tick:log.firstOnline,phase:'container'})
   }
 }
 events.sort((a,b)=>a.tick-b.tick)
 for(const [phase,label] of [['ground','開始落地試運'],['build','決定施工'],['container','首站完工']]){
   let event=events.find(e=>e.phase===phase)
   if(phase==='container'&&event)event={...event,tick:race.logistics[event.side].firstOnline||event.tick}
   if(!event)continue
   const {tick,side}=event
   const b=document.createElement('button')
   b.textContent=label+' · '+sides[side]+' T'+fmt(tick)
   b.className=phase==='ground'?'hub':phase==='build'?'gold':'gate'
   b.onclick=()=>{
     pause()
     const frame=race.frames.find(f=>f.tick>=tick)||race.frames.at(-1)
     focusSite(event.site||sitesAt(race,frame).find(s=>s.side===side),side)
     $('layer').value='all';$('rate').value=150
     seek(frame.tick)
   }
   $('jumps').append(b)
 }
 if(dyn){
   const pick=document.createElement('select')
   pick.id='decisions';pick.setAttribute('aria-label','逐次站點決策')
   pick.add(new Option('逐次站點決策…',''))
   events.forEach((e,k)=>{
     if(e.phase!=='watch'||e.tick>1)pick.add(new Option('T'+fmt(e.tick)+' '+sides[e.side]+' '+e.reason,k))
   })
   pick.onchange=()=>{
     if(!pick.value)return
     const e=events[+pick.value]
     pause();focusSite(e.site,e.side)
     $('layer').value=e.phase==='ground'?'loads':'all'
     seek((race.frames.find(f=>f.tick>=e.tick)||race.frames.at(-1)).tick)
     pick.value=''
   }
   if(pick.length>1)$('jumps').append(pick)
 }
}
function createViews(){
 const r=pair[0]
 views=[{room:-1,label:'九房全圖'}]
 for(const kind of ['hub']){
   const seen=new Set()
   for(const race of [...pair].reverse())for(const s of race.sites){
     if(s.kind!==kind)continue
     const k=[s.room,s.x,s.y].join(',')
     if(seen.has(k))continue
     seen.add(k)
     views.push({...s,label:sides[s.side??(s.room===8?1:0)]+'站點'+' ('+s.x+','+s.y+')'})
   }
 }
 for(const room of [...new Set([8,0,...pair.flatMap(o=>o.players.map(p=>p.target))])]){
   r.coords[room].forEach(([x,y],idx)=>views.push({room,x,y,kind:'mine',idx,label:r.rooms[room]+' 礦口 '+(idx+1)+' ('+x+','+y+')'}))
 }
 r.rooms.forEach((label,room)=>views.push({room,label}))
 $('view').replaceChildren(...views.map((v,i)=>new Option(v.label,i)))
}
function depot(f,s){
 return f.rooms[s.room]?.depots?.find(([x,y])=>x===s.x&&y===s.y)
}
function stationValue(s,key){
 return key==='stock'?(s?.stock||0):(s?.stationBuild||0)+(s?.stationRepair||0)
}
function conclusion(r){
 const box=r.el.querySelector('.info')
 box.innerHTML='<b>全場結算 · T'+fmt(r.end)+'</b>'+r.players.map((p,i)=>{
   const log=r.logistics?.[i],val=k=>log?.[k]==null?'—':fmt(log[k])
   const head='<section><strong class="'+(i?'east':'west')+'">'+sides[i]+'　RCL 5 '+(p.milestones.rcl5?'T'+fmt(p.milestones.rcl5):'未達')+'</strong>'
   if(r.variant==='v10'||!log)return head+'</section>'
   const transfer=(label,count,value)=>label+' <em>'+val(count)+' 次 / '+val(value)+'</em>'
   const ground='<p>'+transfer('放下','drops','dropped')+'　'+transfer('撿取','pickups','picked')+'</p>'
   const container='<p>'+transfer('存入','deposits','deposited')+'　'+transfer('領取','withdrawals','withdrawn')+'</p>'
   const online=['container','dynamic'].includes(r.variant)?'　首站 '+(log.firstOnline>0?'T'+val('firstOnline'):log.phase&&log.phase!=='build'?'未啟建':'未完工'):''
   return head+online+(r.variant==='dynamic'?ground+container:r.variant==='container'?container:ground)+(log.autoStored?'<p>額外入庫 <em>'+val('autoStored')+'</em></p>':'')+
     '<p>建造 <em>'+val('stationBuild')+'</em>　維修 <em>'+val('stationRepair')+'</em>　末幀庫存 <em>'+val('stock')+'</em></p></section>'
 }).join('')
}
function stationCharts(r,f){
 if(!r.lines)return
 const X=t=>t/times.at(-1)*677
 for(const key of ['stock','cost']){
   const row=r[key+'Row'],max=r[key+'Max'],ctx=row.querySelector('canvas').getContext('2d')
   ctx.clearRect(0,0,680,66)
   ctx.fillStyle='#253a4b';ctx.fillRect(0,60,680,1)
   for(const i of [0,1]){
     ctx.beginPath();ctx.strokeStyle=colors[i];ctx.lineWidth=2.5
     for(const pt of r.lines[key])ctx.lineTo(X(pt[0]),60-pt[i+1]*55/max)
     ctx.stroke()
   }
   ctx.fillStyle='#fff';ctx.fillRect(X(cursor),0,2,66)
   row.querySelector('.axis').textContent='0–'+fmt(max)
   row.querySelector('.values').innerHTML=f.scores.map((s,i)=>{
     const st=s.station
     const amount=key==='stock'?fmt(st?.stock||0):'建 '+fmt(st?.stationBuild||0)+'　修 '+fmt(st?.stationRepair||0)
     return '<span class="'+(i?'east':'west')+'">'+sides[i]+' '+(st?amount:'—')+'</span>'
   }).join('')
 }
}
function addPanel(r){
 const a=document.createElement('article')
 a.className='lab-panel'
 a.innerHTML='<div class="row space"><h2></h2><span class="stat"></span></div><div class="phase-summary"></div><canvas class="map" width="900" height="900"></canvas><p class="why" hidden></p><table><thead><tr><th>起點</th><th>RCL</th><th>累計升級</th><th>累計回運</th><th>近採量</th><th>近回運</th><th>近升級</th><th>生成費</th></tr></thead><tbody></tbody></table><div class="row"><small class="metric">每 500 tick 升級</small><canvas class="spark" width="680" height="66"></canvas></div><div class="station"></div><div class="info"></div>'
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
 const out=s=>(s?.station?.withdrawn||0)+(s?.station?.picked||0)
 r.series.out=samples.map((f,i)=>f.scores.map((s,j)=>out(s)-out(samples[i-1]?.scores[j])))
 r.points=samples.map((f,i)=>f.scores.map((s,j)=>s.upgrades-(samples[i-1]?.scores[j].upgrades||0)))
 r.bg=document.createElement('canvas');r.bg.width=r.bg.height=900
 const ctx=r.bg.getContext('2d')
 r.terrain.forEach((s,j)=>{
  const X=j%3*300,Y=Math.floor(j/3)*300
  for(let i=0;i<2500;i++){ctx.fillStyle=['#172937','#08121a','#274437'][s[i]];ctx.fillRect(X+i%50*6,Y+Math.floor(i/50)*6,6,6)}
  ctx.strokeStyle='#617689';ctx.lineWidth=2;ctx.strokeRect(X,Y,300,300)
 })
 r.el=a;$('maps').append(a);conclusion(r)
 const box=a.querySelector('.station')
 if(r.variant==='v10'){box.innerHTML='<p>V10 基準組沒有站點建修與庫存紀錄。</p>';return}
 r.lines={}
 for(const key of ['stock','cost']){
   r.lines[key]=r.frames.map(f=>[f.tick,...f.scores.map(s=>stationValue(s.station,key))])
   const row=document.createElement('div')
   row.innerHTML='<div class="row"><small>'+(key==='stock'?'站點庫存':'累計建修')+'</small><canvas class="spark" width="680" height="66"></canvas><span class="axis"></span></div><div class="values"></div>'
   const canvas=row.querySelector('canvas')
   canvas.setAttribute('aria-label',key==='stock'?'庫存曲線':'建造與維修累計耗能曲線')
   canvas.onclick=e=>{pause();seek(e.offsetX/canvas.clientWidth*times.at(-1))}
   box.append(row)
   r[key+'Row']=row
 }
}
function summary(){
 $('result').replaceChildren()
 for(let i=0;i<2;i++){
  const [a,b]=pair.map(r=>r.players[i].milestones.rcl5)
  const box=document.createElement('div');box.className='score '+(i?'east':'west')
  const delta=a&&b?(a===b?'同時抵達':(a>b?'節省 ':'多花 ')+fmt(Math.abs(a-b))+' tick'):'未能比較'
  box.innerHTML='<b>'+sides[i]+' RCL 5</b><small>'+(a?fmt(a):'未達')+' → '+(b?fmt(b):'未達')+'</small><strong>'+delta+'</strong>'
  $('result').append(box)
 }
}
async function load(keep=false,focus){
 pause()
 const id=++request,seed=$('seed').value,info=manifest[seed],l=$('left').value,r=$('right').value
 history.replaceState(null,'','#'+[seed,l,r,focus].filter(Boolean).join('/'))
 const prev=cursor,prevView=view()
 $('controls').inert=true;$('note').textContent='載入回放…'
 for(const k of ['maps','result','jumps','delta'])$(k).replaceChildren()
 pair=[]
 try{
  const next=await Promise.all([l,r].map(k=>unpack({label:k,...info[k],variant:k})))
  if(id!==request)return
  pair=next
  times=[...new Set(pair.flatMap(o=>o.frames.map(f=>f.tick)))].sort((a,b)=>a-b)
  $('slider').max=times.at(-1)
  createViews()
  if(keep)$('view').value=Math.max(0,views.findIndex(v=>v.label===prevView.label))
  pair.forEach(addPanel);summary()
  for(const key of ['stock','cost']){
    const peak=Math.max(1,...pair.flatMap(o=>o.lines?.[key].map(([,x,y])=>Math.max(x,y))||[]))
    for(const o of pair)if(o.lines)o[key+'Max']=peak
  }
  addPhaseJumps()
  const first=Math.min(...pair.flatMap(o=>o.players.map(p=>p.milestones.rcl5||Infinity)))
  const jumps=[['開局',1],['T10,000',10000],['T25,000',25000],['T29,000',29000],['首次 RCL 5',first],['結算',times.at(-1)]]
  for(const [label,t] of jumps){
    if(t>times.at(-1))continue
    const b=document.createElement('button')
    b.textContent=label;b.onclick=()=>{pause();seek(t)};$('jumps').append(b)
  }
  for(const [kind,label] of [['hub','站點特寫'],['mine','看礦口']]){
    const k=views.findIndex(v=>v.kind===kind)
    if(k<0)continue
    const b=document.createElement('button')
    b.textContent=label;b.className=kind==='mine'?'gold':kind
    b.onclick=()=>{const site=kind==='hub'&&closestSite(null,cursor);if(site)focusSite(site,site.side);else $('view').value=k;$('rate').value=150;$('layer').value='all';render()}
    $('jumps').append(b)
  }
  $('controls').inert=false;$('note').textContent=''
  if(focus){
    const side=focus==='se'?1:0
    focusSite(closestSite(side,25000),side);$('metric').value='out';$('layer').value='all'
  }
  seek(keep?prev:Math.min(focus?25000:10000,times.at(-1)))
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
 const heat=layer==='heat'||layer==='loads'
 const recent=heat?r.frames.filter(k=>!(k.tick%50)&&k.tick>f.tick-(layer==='loads'?2000:500)&&k.tick<=f.tick):[]
 const label=(s,x,y,color,size=20)=>{
  g.font='bold '+size+'px monospace';g.textAlign='center'
  const w=g.measureText(s).width+12
  g.fillStyle='#06121ae6';g.fillRect(x-w/2,y-size,w,size+7)
  g.fillStyle=color;g.fillText(s,x,y)
 }
 f.rooms.forEach((room,j)=>{
  if(z>=0&&j!==z)return
  g.save();g.translate((j%3*50-ox)*scale,(Math.floor(j/3)*50-oy)*scale)
  for(const [x,y,t] of room.structures)if(t==='road'){g.fillStyle='#af9358';g.fillRect(x*scale,y*scale,scale,scale)}
  if(!heat)for(const [x,y,u,v,i] of room.trails){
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
  for(const [x,y,energy,hits,progress] of room.depots||[]){
    if(r.variant==='dynamic'&&!sitesAt(r,f).some(s=>s.room===j&&s.x===x&&s.y===y))continue
    const d=Math.max(6,scale*.45),online=progress===-1
    g.fillStyle=online?'#42a8f4':'#203b55';g.strokeStyle='#b9e4ff';g.lineWidth=3
    if(!online)g.setLineDash([5,3])
    g.fillRect(tile(x)-d,tile(y)-d,d*2,d*2)
    g.strokeRect(tile(x)-d,tile(y)-d,d*2,d*2);g.setLineDash([])
    if(kind)label(online?'存 '+fmt(energy):'施工',tile(x),tile(y)-scale*.55,'#b9e4ff',20)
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
  for(const s of sitesAt(r,f))if(s.room===j){

    if(s.kind==='hub'){
      g.strokeStyle='#c8a0ff';g.setLineDash([8,5]);g.lineWidth=3
      g.beginPath();g.arc(tile(s.x),tile(s.y),Math.max(12,scale*1.1),0,7);g.stroke();g.setLineDash([])
      g.beginPath();g.arc(tile(s.x),tile(s.y),Math.max(7,scale*.65),0,7);g.stroke()
    }
  }
  function circle(x,y,rad,col,empty){
    g.beginPath();g.arc(tile(x),tile(y),rad,0,7);g.fillStyle=empty?'#0d1924':col;g.fill()
    g.strokeStyle=empty?col:'#07151e';g.lineWidth=empty?2.5:1;g.stroke()
  }
  if(heat){
    const density=new Map()
    for(const k of recent)for(const [t,x,y,e] of k.rooms[j].dots)if(layer==='loads'?t===1&&e>=50:t===1||t===4){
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
  const active=sitesAt(r,f).some(s=>s.kind===kind&&s.room===z&&s.x===cx&&s.y===cy)
  const bin=depot(f,view())
  const pile=f.scores[view().side]?.station?.stock||0
  const phase=f.scores[view().side]?.station?.phase||r.variant
  const state=bin?(bin[4]===-1?'容器 '+fmt(bin[2])+' 能源　耐久 '+fmt(bin[3]):'施工中　進度 '+fmt(bin[4])+'%'):phase==='build'?'準備施工':phase==='container'?'尚未建造':'落地站'
  const caption=kind==='mine'?'礦量 '+fmt(f.rooms[z].sources[idx]):active?state+(phase==='ground'?'　地面 '+fmt(pile):''):'此處未設站點'
  label(caption,450,40,'#f5d76c',28)
 }
}
function render(){
 if(!pair.length)return
 $('slider').value=cursor;$('clock').textContent='T '+fmt(Math.floor(cursor))+' / '+fmt(times.at(-1))
 $('hint').textContent=['heat','loads'].includes($('layer').value)?'出現次數　藍 1　黃 2–4　紅 5 以上':view().kind?'數字為攜帶能源，礦為礦工，車為搬運車':'點房間同步放大'
 for(const r of pair){
   r.points=r.series[$('metric').value]
   r.el.querySelector('.metric').textContent='每 500 tick '+$('metric').selectedOptions[0].textContent
 }
 const high=Math.max(1,...pair.flatMap(o=>o.points.flat()))
 const current=pair.map(r=>{
  const f=r.frames.findLast(k=>k.tick<=cursor)||r.frames[0]
  const old=r.frames.findLast(k=>k.tick<=f.tick-500)
  draw(r,f);phaseSummary(r,f)
  if(r.variant==='dynamic'){
    const side=view().side
    const x=side==null?null:f.scores[side].station
    const note=r.el.querySelector('.why')
    note.hidden=!x
    if(x){
      const h=x.site,last=x.checks.at(-1),e=x.history.at(-1)
      note.textContent=sides[side]+' T'+fmt(e.tick)+' '+e.reason+
        (h?'。選址時累計載貨 '+fmt(h.loaded)+'、空車 '+fmt(h.empty)+'，其中 '+fmt(h.meet)+' 次載貨車移動時附近有空車。':'。')+
        (last?' 最近一期 T'+fmt(last.tick)+' 撿取 '+fmt(last.delivered)+'，站點有貨且有車要卸貨 '+fmt(last.blocked)+' tick。':'')
    }
  }
  const g=r.el.querySelector('.spark').getContext('2d'),X=t=>t/times.at(-1)*678
  g.clearRect(0,0,680,66)
  for(let i=0;i<2;i++){
    g.beginPath();g.strokeStyle=colors[i];g.lineWidth=2.5
    r.points.forEach((p,k)=>{const y=62-p[i]*57/high;g.lineTo(X(k*500),y);g.lineTo(X((k+1)*500),y)})
    g.stroke()
  }
  if(r.variant==='v10'&&$('metric').value==='out'){g.clearRect(0,0,680,66);g.fillStyle='#9fb4c8';g.font='20px system-ui';g.fillText('V10 無此站點',10,40)}
  g.fillStyle='white';g.fillRect(X(cursor),0,2,66)
  r.el.querySelector('.stat').textContent='T '+fmt(f.tick)+(cursor>=r.end?' · 結束':'')
  r.el.querySelector('tbody').innerHTML=f.scores.map((s,i)=>{
    const inc=k=>s[k]-(old?.scores[i][k]||0)
    return '<tr class="'+(i?'east':'west')+'"><td>'+sides[i]+'</td>'+[s.rcl,s.upgrades,s.returned,inc('harvested')-inc('remoteHarvest'),inc('returned'),inc('upgrades'),inc('spent')].map(n=>'<td>'+fmt(n)+'</td>').join('')+'</tr>'
  }).join('')
  stationCharts(r,f)
  return f
 })
 $('delta').textContent=current[0].tick===current[1].tick?'實驗組累計升級差　'+sides.map((name,i)=>{const n=current[1].scores[i].upgrades-current[0].scores[i].upgrades;return name+' '+(n>0?'+':'')+fmt(n)}).join('　'):'快照時間不同，暫不比較升級點數。'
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
 if(!pair.length||['INPUT','SELECT','BUTTON'].includes(e.target.tagName))return
 if(e.key===' '){e.preventDefault();$('play').click()}
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}
}
function select(l='v10',r='dynamic',focus){
 const info=manifest[$('seed').value],keys=Object.keys(info)
 for(const id of ['left','right'])$(id).replaceChildren(...keys.map(k=>new Option(info[k].label||k,k)))
 $('left').value=keys.includes(l)?l:keys[0]
 $('right').value=keys.includes(r)&&r!==$('left').value?r:keys.find(k=>k!==$('left').value)
 load(false,focus)
}
function standings(){
 const body=$('pairs')
 body.replaceChildren()
 for(const [seed,g] of Object.entries(manifest)){
   if(Object.keys(g).length<2)continue
   for(const [i,name] of sides.entries()){
     const versions=['v10','ground','container','dynamic'].map(key=>g[key]?.summary?.[i]?.rcl5)
     const s=g.dynamic?.summary?.[i]?.station25
     const delta=versions[0]&&versions[3]?versions[0]-versions[3]:null,tr=body.insertRow()
     const link=document.createElement('a')
     link.className=i?'east':'west'
     link.textContent=seed+' '+name
     const focus=i?'se':'nw'
     link.href='#'+seed+'/v10/dynamic/'+focus
     link.onclick=e=>{
       if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
       e.preventDefault()
       $('seed').value=seed;select('v10','dynamic',focus)
       $('result').scrollIntoView({block:'start'})
     }
     tr.insertCell().append(versions[0]&&versions[3]?link:link.textContent)
     for(const value of [...versions,delta==null?null:(delta>0?'+':'')+fmt(delta),s?stationValue(s,'cost'):null,s?(s.picked||0)+(s.withdrawn||0):null])
       tr.insertCell().textContent=value==null?'—':typeof value==='number'?fmt(value):value
   }
 }
}
function show(){
 const [s,l,r,focus]=location.hash.slice(1).split('/')
 const keys=Object.keys(manifest).filter(k=>Object.keys(manifest[k]).length>=2)
 if(!keys.length)throw Error('尚無可對照的場次')
 $('seed').replaceChildren(...keys.map(k=>new Option(k,k)))
 $('seed').value=keys.includes(s)?s:keys.includes('41019')?'41019':keys[0]
 select(l,r,['nw','se'].includes(focus)?focus:null)
}
$('seed').onchange=()=>select($('left').value,$('right').value)
for(const id of ['left','right'])$(id).onchange=()=>{
 const other=$(id==='left'?'right':'left')
 if(other.value===$(id).value)other.value=[...other.options].find(o=>o.value!==other.value).value
 load(true)
}
$('swap').onclick=()=>{
 const a=$('left').value;$('left').value=$('right').value;$('right').value=a;load(true)
}
window.addEventListener('hashchange',show)
$('note').textContent='讀取地圖清單…'
fetch('manifest.json').then(res=>res.json()).then(m=>{manifest=m;standings();show()}).catch(e=>{$('note').textContent='無法讀取地圖清單。'+e.message})
