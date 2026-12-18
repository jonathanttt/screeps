;(()=>{
  'use strict'
  const $=id=>document.getElementById(id)
  const all=window.V8DATA?.runs||[]
  const maps=[...new Set(all.map(r=>String(r.map)))]
  let currentMap,runs,baseline,ranked,fastest
  const hit=r=>r.milestones.rcl3||null
  const end=r=>r.frames.at(-1).tick
  if(!maps.length||!window.RoomView){
    $('lead').textContent='找不到完整雙房實測紀錄，請重新整理頁面。'
    return
  }
  const fmt=new Intl.NumberFormat('en-US')
  const num=n=>n==null?'—':fmt.format(n)
  const code=r=>r.id.toUpperCase()
  const label=r=>r.label||code(r)
  const filters=['site','route','body','work']
  const planText=r=>filters.map(k=>r.plan[k]).join(' · ')
  const measurements=new Map(all.map(r=>[r,r.frames.find(f=>f.tick===2000)]))
  const score=r=>$('goal').value==='rcl3'?hit(r):measurements.get(r)?.[$('goal').value]
  const timingText=r=>({
    rcl3:hit(r)?'T'+num(hit(r)):'未達標',
    upgrades:num(measurements.get(r)?.upgrades)+' 點',
    harvested:num(measurements.get(r)?.harvested)+' 能源'
  })[$('goal').value]
  function versus(r,other=baseline){
    if(r===other)return '同圖基準'
    if(!hit(r))return '至 T'+num(end(r))+' 未達標'
    if(!hit(other))return code(other)+' 未達標'
    const d=hit(other)-hit(r)
    return d?'比 '+code(other)+' '+(d>0?'快':'慢')+' '+num(Math.abs(d))+' tick':'與 '+code(other)+' 同時達標'
  }
  function make(tag,text=''){
    const el=document.createElement(tag);el.textContent=text;return el
  }
  function button(text,fn){
    const el=make('button',text);el.type='button';el.onclick=fn;return el
  }
  for(const id of ['runs','details','search','history'])$(id).hidden=false
  const curve=$('curve'),seek=$('seek')
  let run,reference,customReference,index,clock,previous,raf=0,plot,filteredBest,lastV8,showTracks=true
  const colors=RoomView.colors
  const jobs={
    m:['礦工',colors.miner],c:['搬運',colors.carrier],u:['升級',colors.upgrader],
    w:['多工','#c3ef6b'],rm:['遠端礦工','#f99557'],rc:['遠端搬運','#54f5d1'],
    ru:['增援升級','#f496ff'],rw:['遠端多工','#ffe98d']
  }
  const role=name=>name[0]==='r'?name.slice(0,2):name[0]
  const legend={}
  for(const [k,[text,tone]] of Object.entries({...jobs,hollow:['地面能源',colors.pile]})){
    const el=make('span',text);el.style.setProperty('--tone',tone)
    el.className=k
    $('legend').append(el)
    if(k in jobs)legend[k]=el
  }
  const boards=[{name:'W2N2',canvas:$('home')},{name:'W1N2',canvas:$('remote')}]
  const destinations=['主礦 1','主礦 2','東礦 1','東礦 2','控制器']
  const gate=(side,x,y)=>x===(side?0:49)&&run.exits.includes(y)
  let routeIndex=-1
  function tile(side,x,y){
    if(x<0||x>49||y<0||y>49)return 1
    const v=run.terrain?.[side]?.[y*50+x]
    if(v!=null)return Number(v)
    return !gate(side,x,y)&&(x===0||x===49||y===0||y===49)?1:0
  }
  function terrain(c,side,x0,y0,s){
    const floor=new Path2D(),rock=new Path2D(),edges=[]
    const wall=(x,y)=>tile(side,x,y)&1
    const swamp=(x,y)=>tile(side,x,y)===2
    const fixtures=[boards[side].controller,...boards[side].sources]
    for(let y=0;y<50;y++){
      let start=0
      for(let x=0;x<50;x++){
        const a=x0+x*s,b=y0+y*s
        if(wall(x,y)){
          if(x>start)floor.rect(x0+start*s,b,(x-start)*s,s)
          start=x+1
          if(fixtures.some(([i,j])=>x===i&&y===j))continue
          const n=!wall(x,y-1),e=!wall(x+1,y),d=!wall(x,y+1),w=!wall(x-1,y)
          const corners=[w&&n,n&&e,e&&d,d&&w].map(round=>round?s*.22:0)
          rock.roundRect(a-.1,b-.1,s+.2,s+.2,corners)
          edges.push({a,b,n,e,d,w})
          continue
        }
        if(gate(side,x,y)){
          c.fillStyle='#236d69';c.fillRect(a,b,s+.2,s+.2)
        }else if(swamp(x,y)){
          const seed=x*127+y*419+x*y*31
          c.fillStyle=['#2f5538','#355b38','#35553a'][seed%3]
          c.fillRect(a,b,s+.25,s+.25)
          c.fillStyle='#6b8b4469'
          if(!swamp(x,y-1))c.fillRect(a,b,s,s*.12)
          if(!swamp(x-1,y))c.fillRect(a,b,s*.1,s)
          for(let j=1;j<=3;j++){
            c.fillStyle=j===1?'#9fc465a1':j===2?'#203d31bb':'#628549'
            c.fillRect(a+s*(.09+(seed*j%61)/100),b+s*(.12+(seed*(j+3)%67)/100),s*.21,s*.095)
          }
        }
      }
      if(start<50)floor.rect(x0+start*s,y0+y*s,(50-start)*s,s)
    }
    // A single joined silhouette casts the shadow. Only exposed edges get a
    // bevel, preserving solid walls across adjacent tiles at fractional scales.
    c.save();c.shadowColor='#02080fd9';c.shadowBlur=s*.65;c.shadowOffsetY=s*.24
    c.fillStyle='#344859';c.fill(rock);c.restore()
    c.save();c.clip(rock)
    for(const {a,b,n,e,d,w} of edges){
      const tint=Math.round(a*13+b*3)%4
      c.fillStyle=tint===0?'#454f60':tint===1?'#485363':'#414e5d'
      c.fillRect(a,b,s+.25,s+.25)
      if(n){c.fillStyle='#768698';c.fillRect(a,b,s+.2,s*.12)}
      if(w){c.fillStyle='#677685';c.fillRect(a,b,s*.09,s)}
      if(e){c.fillStyle='#273544';c.fillRect(a+s*.88,b,s*.13,s)}
      if(d){c.fillStyle='#1b2836';c.fillRect(a,b+s*.75,s+.2,s*.26)}
    }
    c.restore()
    return floor
  }
  function camera(side){
    const board=boards[side],canvas=board.canvas
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,devicePixelRatio||1)
    const key=[w,h,dpr,currentMap,run.spawn.join(',')].join('/')
    if(board.camera?.key===key&&board.camera.ground===run.terrain[side])return board.camera
    const layer=document.createElement('canvas')
    layer.width=canvas.width=Math.round(w*dpr)
    layer.height=canvas.height=Math.round(h*dpr)
    const c=layer.getContext('2d')
    c.scale(layer.width/w,layer.height/h)
    const size=Math.min(w,h)/50,x0=(w-size*50)/2,y0=(h-size*50)/2
    const X=x=>x0+(x+.5)*size,Y=y=>y0+(y+.5)*size
    const bg=c.createRadialGradient(w*.5,h*.55,0,w*.5,h*.55,Math.max(w,h)*.65)
    bg.addColorStop(0,'#17343a');bg.addColorStop(1,'#091621')
    c.fillStyle=bg;c.fillRect(0,0,w,h)
    for(let x=0;x<50;x++)for(let y=0;y<50;y++){
      const a=x0+x*size,b=y0+y*size
      if(a+size<0||a>w||b+size<0||b>h)continue
      c.fillStyle='#62899521'
      c.fillRect(a,b,1,size);c.fillRect(a,b,size,1)
      if((x*13+y*17)%47===0){c.fillStyle='#78a9b43d';c.fillRect(X(x),Y(y),2,2)}
    }
    const floor=terrain(c,side,x0,y0,size)
    function glow(x,y,tone){
      const r=size*3.7,g=c.createRadialGradient(X(x),Y(y),0,X(x),Y(y),r)
      g.addColorStop(0,tone+'55');g.addColorStop(1,tone+'00')
      c.fillStyle=g;c.fillRect(X(x)-r,Y(y)-r,2*r,2*r)
    }
    const [tx,ty]=board.controller
    glow(tx,ty,colors.controller)
    c.lineWidth=1;c.strokeStyle='#bd97fa70';c.setLineDash([3,4])
    c.strokeRect(X(tx)-size*3.5,Y(ty)-size*3.5,size*7,size*7);c.setLineDash([])
    if(!side)glow(...run.spawn,colors.spawn)
    board.sources.forEach(([x,y],i)=>glow(x,y,i?colors.far:colors.near))
    const edge=side?0:w
    for(const y of run.exits){
      c.fillStyle='#6af2d8';c.fillRect(edge-(side?0:2),Y(y)-size/2,2,size+.1)
      if(!run.exits.includes(y-1)||!run.exits.includes(y+1))continue
      c.strokeStyle='#bafff0';c.lineWidth=1.25
      const dir=y%2?1:-1,a=X(side?0:49)
      c.beginPath();c.moveTo(a-dir*size*.26,Y(y)-size*.32)
      c.lineTo(a+dir*size*.2,Y(y));c.lineTo(a-dir*size*.26,Y(y)+size*.32);c.stroke()
    }
    board.camera={key,w,h,size,layer,x0,y0,X,Y,floor,ground:run.terrain[side]}
    return board.camera
  }
  function steps(r,side,tick){
    const segments=new Map()
    for(const track of r.tracks?.[side]||[]){
      // track[0] is the first recorded tick. Each subsequent pair is an
      // actual coordinate, including stationary ticks and no room transitions.
      const from=Math.max(track[0]+1,tick-34),to=Math.min(tick,track[0]+(track.length-3)/2)
      for(let t=to;t>=from;t--){
        const j=1+(t-track[0])*2
        const x=track[j-2],y=track[j-1],a=track[j],b=track[j+1]
        if(Math.max(Math.abs(x-a),Math.abs(y-b))!==1)continue
        if((tile(side,x,y)|tile(side,a,b))&1)continue
        const u=x+50*y,v=a+50*b,key=Math.min(u,v)*2500+Math.max(u,v)
        if((segments.get(key)?.t??-1)>=t)continue
        segments.set(key,{x,y,a,b,t})
      }
    }
    return segments
  }
  function drawTrails(c,side,tick){
    const {size:s,X,Y,floor}=boards[side].camera
    const moves=$('trails').checked?steps(run,side,tick):null
    boards[side].canvas.dataset.segments=moves?.size||0
    if(!moves?.size)return
    c.save();c.clip(floor);c.lineCap='round'
    c.strokeStyle='#58e6d0'
    c.lineWidth=Math.max(1.85,Math.min(3.6,s*.245))
    for(const {x,y,a,b,t} of moves.values()){
      c.globalAlpha=.5+.5*(1-(tick-t)/35)
      c.beginPath();c.moveTo(X(x),Y(y));c.lineTo(X(a),Y(b));c.stroke()
    }
    c.restore()
  }
  function drawRoutes(c,side){
    const {X,Y,floor,size}=boards[side].camera
    const drawn=[]
    if($('routes').checked){
      c.save();c.clip(floor);c.strokeStyle='#ffffff';c.lineWidth=routeIndex<0?1.45:2.3
      c.shadowColor='#030908';c.shadowBlur=2
      c.setLineDash([Math.max(3,size*.42),Math.max(3,size*.42)])
      run.routes.forEach((route,i)=>{
        if(routeIndex>=0&&routeIndex!==i)return
        let previous
        c.beginPath()
        for(const [room,x,y] of route){
          // The border transition is two separate samples in two canvases.
          if(room!==side||(tile(side,x,y)&1)){previous=null;continue}
          if(previous&&Math.max(Math.abs(x-previous[0]),Math.abs(y-previous[1]))===1)c.lineTo(X(x),Y(y))
          else c.moveTo(X(x),Y(y))
          previous=[x,y]
        }
        if(previous||route.some(([room])=>room===side)){c.stroke();drawn.push(i)}
      })
      c.restore()
    }
    boards[side].canvas.dataset.routes=drawn.join(',')
  }
  function drawRoom(side,f,pop){
    const board=boards[side],canvas=board.canvas,c=canvas.getContext('2d'),room=f.rooms[side]
    for(const [name] of room.dots)if(role(name) in pop)pop[role(name)]++
    if(!canvas.clientWidth)return
    const {w,h,layer,X,Y,size:s}=camera(side)
    c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
    c.drawImage(layer,0,0,w,h)
    c.textAlign='center';c.textBaseline='middle'
    c.font='600 '+(w<425?10:12)+'px system-ui,sans-serif'
    // Anchor labels over quiet squares. Cache decisions per camera and run
    // so a moving creep never causes a label to jump between frames.
    const cache=board.camera
    if(cache.run!==run){
      cache.run=run
      cache.tags=[]
      const activity=new Map()
      for(const frame of run.frames)for(const [,x,y] of frame.rooms[side].dots){
        const pos=x+y*50
        activity.set(pos,(activity.get(pos)||0)+1)
      }
      cache.traffic=[...activity].map(([p,n])=>[p%50,Math.floor(p/50),n])
    }
    const boxes=cache.tags
    let tagIndex=0
    const anchors=[...board.sources,board.controller,...(!side?[run.spawn]:[])]
    function tag(x,y,text,tone){
      if(!$('labels').checked)return
      // Find clear ground beside each landmark, keeping the same position
      // throughout playback as nearby workers and resource counts change.
      const labelWidth=c.measureText(text.replace(/[\d,]+$/,'3,000')).width+12
      const half=labelWidth/2,margin=Math.max(13,s*1.8)
      let best=boxes[tagIndex]
      if(!best)for(const distance of [margin,margin+16,margin+36]){
        for(const [dx,dy] of [[0,-1],[0,1],[1,0],[-1,0],[1,-1],[-1,-1],[1,1],[-1,1]]){
          const a=Math.max(half+3,Math.min(w-half-3,x+dx*(distance+half)))
          const b=Math.max(11,Math.min(h-11,y+dy*(distance+9)))
          const inside=(u,v,pad)=>Math.abs(a-X(u))<half+pad&&Math.abs(b-Y(v))<9+pad
          let penalty=Math.hypot(a-x,b-y)
          for(const box of boxes)if(Math.abs(a-box.a)<half+box.half+4&&Math.abs(b-box.b)<21)penalty+=4000
          for(const landmark of anchors){
            const [u,v]=landmark
            if(inside(u,v,s*1.6))penalty+=1000
            if(landmark===board.controller&&inside(u,v,s*3.7))penalty+=200
          }
          for(const exit of run.exits)if(inside(side?0:49,exit,s))penalty+=100
          for(const [u,v,count] of cache.traffic)if(inside(u,v,s*.6))penalty+=Math.min(15,count)*4
          for(const [,u,v] of room.dots)if(inside(u,v,s*.55))penalty+=120
          for(const path of run.routes)for(const [r,u,v] of path)if(r===side&&inside(u,v,2))penalty+=12
          if(!best||best.penalty>penalty)best={a,b,half,penalty}
        }
      }
      boxes[tagIndex++]=best
      const {a,b}=best
      const ww=c.measureText(text).width+11
      c.strokeStyle=tone+'85';c.lineWidth=1
      c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()
      c.beginPath();c.roundRect(a-ww/2,b-9,ww,18,5)
      c.fillStyle='#08131ef2';c.fill();c.stroke()
      c.fillStyle=tone;c.fillText(text,a,b+.5)
    }
    function disk(x,y,r,tone,stroke=0){
      c.beginPath();c.arc(X(x),Y(y),r,0,Math.PI*2)
      if(stroke){c.lineWidth=stroke;c.strokeStyle=tone;c.stroke()}
      else{c.fillStyle=tone;c.fill()}
    }
    drawTrails(c,side,f.tick)
    drawRoutes(c,side)
    for(const [x,y] of room.piles||[])disk(x,y,s*.5,colors.pile,1.4)
    const [tx,ty]=board.controller
    if(!side)tag(X(run.spawn[0]),Y(run.spawn[1]),'基地','#90f3d8')
    tag(X(tx),Y(ty),'控制器','#ceb3ff')
    board.sources.forEach(([x,y],i)=>{
      const tone=i?colors.far:colors.near
      tag(X(x),Y(y),destinations[2*side+i]+' · '+num(room.sources[i]),tone)
      c.fillStyle=room.sources[i]?tone:'#7c7163';c.fillRect(X(x)-s*.49,Y(y)-s*.49,s*.98,s*.98)
      c.fillStyle='#ffffffb0';c.fillRect(X(x)-s*.4,Y(y)-s*.4,s*.8,Math.min(2,s*.22))
    })
    if(!side){
      disk(...run.spawn,s*.75,'#06171d');disk(...run.spawn,s*.64,colors.spawn,2);disk(...run.spawn,s*.29,'#ecffff')
    }
    c.save();c.translate(X(tx),Y(ty));c.rotate(Math.PI/4)
    c.fillStyle=colors.controller;c.fillRect(-s*.48,-s*.48,s*.96,s*.96);c.restore()
    for(const [name,x,y,energy] of room.dots){
      const k=role(name),tone=jobs[k]?.[1]||'#ffffff',radius=Math.max(2.25,s*.36)
      disk(x,y,radius+1,'#061420');disk(x,y,radius,tone)
      if(energy)disk(x,y,radius*.47,'#ffffff')
    }
  }
  function nearest(r,t){
    return r.frames.reduce((closest,f,i)=>Math.abs(t-f.tick)<Math.abs(t-r.frames[closest].tick)?i:closest,0)
  }
  function chart(){
    const series=[...new Set([run,reference,fastest,filteredBest].filter(Boolean))]
    const field=$('field').value,period=$('window').value
    const from=0
    const longest=Math.max(...series.map(end))
    const to=period==='opening'?1500:Math.ceil((period==='rcl3'?Math.max(...series.map(r=>hit(r)||end(r))):longest)/500)*500
    const mark=period==='opening'?(run.milestones.firstReturn||500):hit(run)
    const w=curve.clientWidth,h=curve.clientHeight,dpr=Math.min(2,devicePixelRatio||1)
    const layer=document.createElement('canvas')
    layer.width=curve.width=Math.round(w*dpr);layer.height=curve.height=Math.round(h*dpr)
    const c=layer.getContext('2d');c.scale(layer.width/w,layer.height/h)
    let max=0
    for(const r of series)for(const f of r.frames)if(f.tick>=from&&f.tick<=to&&f[field]!=null){
      max=Math.max(max,f[field])
    }
    const step=Math.max(1,Math.ceil(max/4))
    const x=t=>54+(w-79)*(t-from)/(to-from),y=n=>h-23-(h-54)*n/(4*step)
    c.font='12px Consolas,monospace';c.textAlign='right';c.textBaseline='middle'
    for(let j=0;j<=4;j++){
      const v=j*step
      c.fillStyle='#324253';c.fillRect(54,y(v),w-79,1)
      c.fillStyle='#a2b5c8';c.fillText(num(v),45,y(v))
    }
    c.textAlign='center'
    const divisions=w<420?4:6
    for(let j=0;j<=divisions;j++){
      const t=Math.round(from+j*(to-from)/divisions);c.fillText(num(t),x(t),h-7)
    }
    if(mark&&mark<=to){
      c.setLineDash([3,4]);c.strokeStyle='#afc2d2';c.beginPath()
      c.moveTo(x(mark),25);c.lineTo(x(mark),h-23);c.stroke();c.setLineDash([])
      c.fillStyle='#c4d5e8';c.fillText('T'+mark,x(mark),14)
    }
    const tones=['#77ebc1','#ffbb64','#bc9aff','#67bef8']
    const tone=r=>r===run?tones[run===baseline?1:0]:r===reference?tones[run===baseline?0:1]:r===fastest?tones[2]:tones[3]
    $('lines').replaceChildren(...series.map(r=>{
      const el=button(label(r),()=>choose(r))
      el.dataset.run=r.id;el.style.setProperty('--tone',tone(r));el.setAttribute('aria-pressed',r===run)
      return el
    }))
    for(const r of series.reverse()){
      c.beginPath();let connected=false
      for(const f of r.frames){
        if(f.tick<from||f.tick>to||f[field]==null){connected=false;continue}
        if(connected)c.lineTo(x(f.tick),y(f[field]))
        else c.moveTo(x(f.tick),y(f[field]))
        connected=true
      }
      c.strokeStyle=tone(r);c.lineWidth=r===run?2.7:1.7
      if(r===reference)c.setLineDash([5,3])
      c.stroke();c.setLineDash([])
    }
    plot={layer,w,h,x,y,from,to,field,color:tone(run)}
  }
  function drawChart(f){
    const {layer,w,h,x,y,field,from,to,color}=plot
    const c=curve.getContext('2d')
    c.setTransform(curve.width/w,0,0,curve.height/h,0,0)
    c.clearRect(0,0,w,h);c.drawImage(layer,0,0,w,h)
    if(f.tick<from||f.tick>to)return
    c.fillStyle='#ffffffa8';c.fillRect(x(f.tick),25,1,h-47)
    if(f[field]!=null){
      c.beginPath();c.arc(x(f.tick),y(f[field]),4.5,0,2*Math.PI);c.fillStyle=color;c.fill()
    }
  }
  const metricFields=['upgrades','harvested','remoteHarvest','returned','spent','bank','multiWorkers','switches']
  const metrics=metricFields.map(field=>{
    const tr=make('tr'),title=make('th',$('field').querySelector('[value="'+field+'"]').textContent)
    tr.dataset.field=field;title.scope='row'
    const cells=[make('td'),make('td')]
    tr.append(title,...cells);$('metrics').append(tr)
    return {field,cells}
  })
  const hint='點選方格查看座標與載量。主房東側出口 x49 ⇄ 鄰房西側出口 x0。'
  let inspected
  function inspect(f){
    if(!inspected){$('inspect').textContent=hint;return}
    const {side,x,y}=inspected,board=boards[side],room=f.rooms[side]
    if(!room){$('inspect').textContent=hint;return}
    const at=(a,b)=>a===x&&b===y
    const details=[board.name+' ('+x+', '+y+')']
    if(!board.sources.some(([a,b])=>at(a,b))&&!at(...board.controller)){
      const v=tile(side,x,y)
      details.push(v&1?'岩壁':v===2?'沼澤':'平原')
    }
    board.sources.forEach(([a,b],i)=>{if(at(a,b))details.push('礦源 '+num(room.sources[i]))})
    if(at(...board.controller))details.push(side?'鄰房控制器':'主房控制器')
    if(!side&&at(...run.spawn))details.push('基地 '+num(f.bank))
    for(const [name,a,b,energy] of room.dots)if(at(a,b))details.push((jobs[role(name)]?.[0]||'工人')+' '+name+' 攜帶 '+num(energy))
    for(const [a,b,energy] of room.piles||[])if(at(a,b))details.push('地面能源 '+num(energy))
    if(gate(side,x,y))details.push('跨房出入口')
    if($('routes').checked)run.routes.forEach((path,i)=>{
      if((routeIndex<0||routeIndex===i)&&path.some(([r,a,b])=>r===side&&at(a,b)))details.push('通往'+destinations[i])
    })
    $('inspect').textContent=details.join('　·　')
  }
  boards.forEach(({canvas},side)=>{
    function identify(e){
      const {x0,y0,size}=boards[side].camera
      const x=Math.floor((e.offsetX-x0)/size),y=Math.floor((e.offsetY-y0)/size)
      inspected={side,x,y};inspect(run.frames[index])
    }
    canvas.onpointerdown=identify
    canvas.onpointermove=e=>{if(e.pointerType==='mouse')identify(e)}
    canvas.onpointerleave=e=>{if(e.pointerType==='mouse'){inspected=null;inspect(run.frames[index])}}
  })
  function render(){
    const f=run.frames[index],pop=Object.fromEntries(Object.keys(jobs).map(k=>[k,0]))
    drawRoom(0,f,pop);drawRoom(1,f,pop)
    for(const k of Object.keys(jobs))legend[k].textContent=jobs[k][0]+' '+pop[k]
    inspect(f)
    $('rcl').textContent='RCL '+f.rcl+' · 基地 '+num(f.bank)
    $('eastCount').textContent='鄰房工人 '+f.rooms[1].dots.length+' 隻'
    $('localHarvest').textContent=num(f.harvested-f.remoteHarvest)
    for(const k of ['remoteHarvest','returned','switches'])$(k).textContent=num(f[k])
    $('clock').textContent='T'+f.tick+' / '+end(run)
    const gap=Math.max(0,45200-f.upgrades)
    $('goalGap').replaceChildren('T'+num(f.tick)+'　主房升級 '+num(f.upgrades)+' 點，',
      make('strong',gap?'距 RCL 3 還差 '+num(gap)+' 點。':'已達 RCL 3。'))
    seek.value=index;seek.setAttribute('aria-valuetext','T'+f.tick)
    const other=reference.sameTick?.[f.tick]||reference.frames[nearest(reference,f.tick)]
    $('selected').replaceChildren(code(run),make('small','T'+num(f.tick)))
    $('reference').replaceChildren(code(reference),make('small','T'+num(other.tick)))
    $('note').textContent=other.tick===f.tick?'兩組顯示同一 tick 的實測數字。':
      f.tick>end(reference)?code(reference)+' 已結束，右欄顯示該場最後一筆。':'右欄顯示時間最接近的實測紀錄。'
    $('phase').textContent='種子 '+currentMap
    for(const {field,cells} of metrics){
      cells[0].textContent=num(f[field]);cells[1].textContent=num(other[field])
    }
    drawChart(f)
  }
  function stop(){
    cancelAnimationFrame(raf);raf=0;$('play').textContent='播放'
  }
  function jump(i){
    stop();index=i;clock=run.frames[index].tick;render()
  }
  function animate(now){
    clock+=Math.min(200,now-previous)*Number($('speed').value)/1000;previous=now
    const old=index
    while(index<run.frames.length-1&&run.frames[index+1].tick<=clock)index++
    if(index!==old)render()
    if(index===run.frames.length-1)stop()
    else raf=requestAnimationFrame(animate)
  }
  function showBodies(r){
    $('bodies').hidden=!r.bodies?.length
    if(!r.bodies?.length)return
    let workers=0,total=0
    $('bodyRows').replaceChildren(...r.bodies.map(([job,body,cost,count])=>{
      const row=make('tr'),name=make('th',job),parts=make('td')
      name.scope='row';workers+=count;total+=cost*count
      for(const token of body.split(/\s*·\s*/)){
        const el=make('span',token)
        el.dataset.part=token.split(/\s+/).at(-1);parts.append(el)
      }
      row.append(name,parts,make('td',num(cost)),make('td',num(count)))
      return row
    }))
    $('bodySummary').textContent=code(r)+' · '+num(workers)+' 隻 · '+num(total)+' 能源'
  }
  const events={start:'開局',firstCross:'出境',remoteStart:'東礦開採',firstReturn:'首次帶回',before:'進度',target:'進度',
    rcl2:'RCL 2',rcl3:'RCL 3',finish:'結束'}
  function selectPath(i){
    routeIndex=i
    $('pathFocus').hidden=i<0
    if(i>=0){
      $('routes').checked=true
      $('routeDetail').textContent='基地 → '+destinations[i]+' · '+run.steps[i]+' 步 · 成本 '+run.costs[i]
      $('view').value='full';$('maps').dataset.view='full'
    }
    for(const [j,node] of [...$('paths').children].entries())node.setAttribute('aria-pressed',j===i)
  }
  function showRoutes(r){
    selectPath(-1)
    $('basePosition').textContent='基地 ('+r.spawn.join(', ')+') · '+r.plan.site
    $('candidateCount').textContent='此方案評估 '+num(r.candidateCount)+' 個候選位置。'
    $('paths').replaceChildren(...destinations.map((dest,i)=>{
      const el=button(dest,()=>{
        selectPath(routeIndex===i?-1:i)
        render()
        $(routeIndex===-1?'maps':'pathFocus').scrollIntoView({block:'start'})
      })
      el.dataset.route=i
      el.setAttribute('aria-pressed',false)
      el.append(make('strong',num(r.steps[i])+' 步'),make('span','成本 '+num(r.costs[i])))
      return el
    }))
  }
  function setReference(other){
    reference=other
    $('referenceRun').value=other.id
    $('compare').textContent='看 '+code(other)+' 對照'
    $('delta').textContent=versus(run,other)
  }
  function choose(r,at=end(r),swap=false){
    const previousRun=run
    run=r;inspected=null
    boards.forEach((board,i)=>{board.sources=r.coords[i];board.controller=r.controllers[i]})
    showRoutes(r)
    const available=r.tracks?.some(room=>room.length)
    $('trails').disabled=!available
    $('trails').checked=!!available&&showTracks
    $('trailText').textContent=available?'己方足跡':'本場無逐 tick 軌跡'
    if(at==='preview'){
      // Prefer a real sample with activity on both sides of the exit. The
      // preview tick has no effect on the recorded final score or ranking.
      let top=-1
      for(const f of r.frames){
        if(!available||f.tick>(hit(r)||end(r)))break
        const west=steps(r,0,f.tick).size,east=steps(r,1,f.tick).size
        const value=west+east+Math.min(west,east)*2
        if(value>top){at=f.tick;top=value}
      }
      if(at==='preview')at=end(r)
    }
    if(r!==baseline)lastV8=r
    if(swap&&customReference)customReference=previousRun
    if(customReference===r||customReference===baseline)customReference=null
    $('referenceRun').replaceChildren(...ranked.filter(o=>o!==r).map(o=>new Option(label(o),o.id)))
    setReference(swap?previousRun:customReference||(r===baseline?lastV8:baseline))
    $('run').value=r.id
    $('name').textContent=label(r)
    $('time').textContent=hit(r)?'RCL 3 · T'+num(hit(r)):'未到 RCL 3'
    $('description').textContent=r.description||''
    $('activePlan').textContent=planText(r)
    $('workSummary').textContent='整場有 '+num(r.stats.multiWorkers)+' 隻工人既採礦又升級，共切換 '+num(r.stats.switches)+' 次。'
    showBodies(r)
    $('stats').classList.toggle('reversed',r===baseline)
    for(const el of $('rank').children)el.setAttribute('aria-pressed',el.dataset.run===r.id)
    const ticks={start:r.frames[0].tick,before:1999,target:2000,...r.milestones,finish:end(r)}
    $('jumps').replaceChildren()
    for(const k of Object.keys(events).filter(k=>ticks[k]>0).sort((a,b)=>ticks[a]-ticks[b])){
      if(k==='finish'&&Object.keys(events).some(key=>key!==k&&ticks[key]===end(r)))continue
      const i=r.frames.findIndex(f=>f.tick===ticks[k])
      if(i<0)continue
      const el=button(events[k]+' · T'+ticks[k],()=>jump(i))
      el.dataset.event=k;el.dataset.tick=ticks[k]
      $('jumps').append(el)
    }
    seek.max=r.frames.length-1;chart();jump(nearest(r,at))
  }
  function replay(r){
    const tick=$('goal').value==='rcl3'?hit(r):2000
    choose(r,tick||end(r));$('runs').scrollIntoView({block:'start'})
  }
  function applyFilters(){
    const goal=$('goal').value
    const matches=ranked.filter(r=>filters.every(k=>!$(k).value||String(r.plan[k])===$(k).value)
      &&(goal==='rcl3'||score(r)!=null))
    // Keep the measured order for ties. Never substitute a nearby frame for T2000.
    if(goal!=='rcl3')matches.sort((a,b)=>score(b)-score(a))
    filteredBest=matches.find(r=>score(r)!=null)
    $('actual').hidden=!filteredBest
    $('progress').replaceChildren()
    if(filteredBest){
      const ties=matches.filter(r=>score(r)===score(filteredBest)).length
      const metric={rcl3:'升到 RCL 3',upgrades:'T2,000 升級',harvested:'T2,000 採礦'}[goal]
      $('progress').append('符合 '+matches.length+' 組，',make('b',label(filteredBest)+' · '+metric+' '+timingText(filteredBest)),
        ties>1?'（共 '+ties+' 組並列）':'')
      $('winningPlan').textContent=planText(filteredBest)
    }else{
      $('progress').textContent=matches.length?'符合 '+matches.length+' 組，但主房都未達 RCL 3。':
        '這批實測沒有符合的組合，請放寬篩選條件。'
      $('winningPlan').textContent=''
    }
    let place=0
    $('rank').replaceChildren(...matches.map((r,i)=>{
      if(!i||score(r)!==score(matches[i-1]))place=i+1
      const el=button('',()=>replay(r)),timing=make('span',timingText(r))
      timing.className='tick';el.dataset.run=r.id;el.style.setProperty('--tone','#77ebc1')
      timing.append(make('small',goal==='rcl3'?versus(r):hit(r)?'RCL 3 · T'+num(hit(r)):'未達 RCL 3'))
      el.setAttribute('aria-pressed',r===run)
      el.append(make('span',(score(r)==null?'—':place)+'　'+label(r)),make('small',planText(r)),timing)
      return el
    }))
    $('rank').scrollTop=0
    if(run){chart();render()}
  }
  for(const id of filters)$(id).onchange=applyFilters
  $('goal').onchange=()=>{
    $('field').value=$('goal').value==='harvested'?'harvested':'upgrades'
    $('window').value='all'
    applyFilters()
  }
  $('reset').onclick=()=>{
    for(const id of filters)$(id).value=''
    $('goal').value='rcl3';$('goal').onchange()
  }
  $('actual').onclick=()=>replay(filteredBest)
  $('referenceRun').onchange=()=>{
    const other=runs.find(r=>r.id===$('referenceRun').value)
    customReference=other===baseline?null:other
    setReference(other)
    chart();render()
  }
  $('compare').onclick=()=>choose(reference,index===run.frames.length-1?end(reference):run.frames[index].tick,true)
  $('trails').onchange=()=>{showTracks=$('trails').checked;render()}
  $('showAll').onclick=$('routes').onchange=()=>{selectPath(-1);render()}
  $('labels').onchange=render
  $('view').onchange=()=>{
    $('maps').dataset.view=$('view').value
    inspected=null;render()
  }
  $('run').onchange=()=>choose(runs.find(r=>r.id===$('run').value))
  $('play').onclick=()=>{
    if(raf)return stop()
    if(index===run.frames.length-1)jump(0)
    previous=performance.now();$('play').textContent='暫停';raf=requestAnimationFrame(animate)
  }
  seek.oninput=()=>jump(Number(seek.value))
  $('field').onchange=$('window').onchange=()=>{chart();render()}
  curve.onclick=e=>{
    const dx=e.clientX-curve.getBoundingClientRect().left-54
    const t=plot.from+Math.max(0,Math.min(1,dx/(plot.w-79)))*(plot.to-plot.from)
    jump(nearest(run,t))
  }
  window.addEventListener('resize',()=>{chart();render()})
  function changeMap(name,requested){
    stop();run=null;customReference=null;currentMap=name
    runs=all.filter(r=>String(r.map)===name)
    baseline=runs.find(r=>r.baseline)
    ranked=[...runs].sort((a,b)=>(hit(a)??Infinity)-(hit(b)??Infinity))
    fastest=ranked.find(hit)
    lastV8=ranked.find(r=>r!==baseline)
    $('world').value=name
    const complete=ranked.filter(hit).length
    $('lead').textContent='種子 '+name+' · '+ranked.length+' 組策略中 '+complete+' 組升到 RCL 3。'
    if(fastest){
      const leaders=ranked.filter(r=>hit(r)===hit(fastest))
      const winners=leaders.length>1?leaders.map(code).join('、')+' 共 '+leaders.length+' 組並列最快':label(fastest)+' 最快'
      $('lead').append(make('b',winners+'，耗時 '+num(hit(fastest))+' tick'),fastest===baseline?'。':'，'+versus(fastest)+'。')
    }
    $('filterTitle').textContent='種子 '+name+' 實測篩選'
    for(const id of filters){
      $(id).replaceChildren(new Option('全部',''))
      for(const v of new Set(ranked.map(r=>r.plan[id])))$(id).append(new Option(v,v))
    }
    $('run').replaceChildren(...ranked.map(r=>new Option(label(r),r.id)))
    $('goal').value='rcl3';$('field').value='upgrades';$('window').value='all'
    applyFilters()
    const active=runs.find(r=>r.id===requested)||ranked.find(r=>r.milestones.firstReturn)||ranked[0]
    choose(active,'preview')
  }
  $('world').replaceChildren(...maps.map(name=>new Option(name,name)))
  $('world').onchange=()=>{
    changeMap($('world').value)
    if(location.protocol!=='file:'){
      const url=new URL(location.href);url.searchParams.set('map',currentMap);url.hash=''
      history.replaceState(null,'',url)
    }
  }
  const hash=location.hash.slice(1)
  const requested=new URLSearchParams(location.search).get('map')||hash
  const direct=all.find(r=>r.id===hash)
  changeMap(maps.includes(requested)?requested:(direct?String(direct.map):maps[0]),hash)
  // Independent long runs store controller progress and population samples.
  // They have no post-RCL 3 positions and never feed the room renderer.
  function longDashboard(){
    const entries=window.V8LONG?.runs?.filter(r=>r.samples?.length)
    if(!entries?.length)return
    $('longLink').hidden=$('rcl5').hidden=false
    const chart=$('longPlot'),timeline=$('longSeek')
    const colors=['#58e6d0','#ffba71','#7bc2ff','#e8a2ff','#c2ea70']
    const tone=r=>colors[entries.indexOf(r)%colors.length]
    const last=r=>r.samples.at(-1)
    const t=(r,k)=>r.milestones?.['rcl'+k]
    const complete=entries.filter(r=>t(r,5))
    const fastest=Math.min(...complete.map(r=>t(r,5)))
    const lead=complete.filter(r=>t(r,5)===fastest).map(code).join('、')
    $('longIntro').append('另選 '+entries.length+' 組策略，從開局連續跑到 RCL 5 或實測終點。')
    if(complete.length)$('longIntro').append(make('b',complete.length+' 組達標，'+lead+' 最快，耗時 '+num(fastest)+' tick。'))
    else $('longIntro').append('這批長跑尚無策略升到 RCL 5。')
    $('longIntro').append('後段只記錄升級與人口，雙房座標回放保留至 RCL 3 測試結束。')
    const original=window.V8LONG.originals||[]
    if(original.length){
      $('longOriginal').hidden=false
      const empty=original.filter(r=>r.samples.some(s=>s.tick===14500&&s.home===0&&s.east===0))
      const note=empty.length?'T14,500 時有 '+empty.length+' 場兩房人口都歸零。':''
      $('originalNote').textContent=original.map(code).join('、')+' 原本在 T10,000 停止補員。'+note+
        '下表與曲線使用持續補員版，這些策略只將退役時限延至 T80,001。'+(entries.some(r=>r.id==='f31')?'F31 本來就持續補員。':'')
    }
    // Compare only strategies sharing the same exact map. Rate uses the
    // recorded totals at each transition, including overshoot on that tick.
    const group=entries.filter(r=>entries.some(o=>o!==r&&o.seed===r.seed))
    const reference=group.find(r=>r.id==='a31')||group[0]
    const compare=group.filter(r=>r.seed===reference?.seed)
    if(compare.length>1){
      const box=$('longCompare'),table=make('table')
      box.append(make('b','同圖比較 · 種子 '+reference.seed),
        make('p','達標時間與 '+code(reference)+' 比較，以 tick 計。後段為各組從 RCL 3 到 RCL 5 的耗時與平均升級速度。'))
      const headings=make('tr')
      for(const title of ['策略','到 RCL 3','到 RCL 5','後段耗時','點／tick'])headings.append(make('th',title))
      table.createTHead().append(headings)
      const body=table.createTBody()
      for(const r of compare){
        const row=make('tr')
        row.dataset.run=r.id;row.style.setProperty('--tone',tone(r))
        row.append(make('th',code(r)))
        for(const k of [3,5]){
          const gap=t(r,k)-t(reference,k)
          const cell=make('td')
          cell.textContent=!t(r,k)?'未達':r===reference?'基準':!t(reference,k)?'—':gap===0?'同時':(gap>0?'慢 ':'快 ')+num(Math.abs(gap))
          if(Number.isFinite(gap)&&gap)cell.className=gap<0?'faster':'slower'
          row.append(cell)
        }
        const from=r.samples.find(s=>s.tick===t(r,3)),to=r.samples.find(s=>s.tick===t(r,5))
        const span=from&&to&&to.tick-from.tick
        row.append(make('td',span?num(span):'—'),make('td',span?((to.upgrades-from.upgrades)/span).toFixed(2):'—'))
        body.append(row)
      }
      box.append(table)
    }else $('longCompare').hidden=true
    let active=compare.find(r=>r.id==='f31')||reference||complete[0]||entries[0],sample=last(active),axis
    const maxTick=Math.max(...entries.map(r=>last(r).tick))
    const rows=new Map(),lines=new Map()
    for(const r of entries){
      const row=make('tr'),name=make('th'),pick=()=>show(r,last(r))
      row.dataset.run=r.id;row.style.setProperty('--tone',tone(r))
      name.scope='row'
      const select=button(code(r),pick)
      select.append(make('small',String(r.seed)))
      name.append(select);row.append(name)
      for(let k=2;k<=5;k++){
        const cell=make('td'),at=t(r,k),prev=k===2?0:t(r,k-1)
        cell.dataset.level=k
        if(at){
          const jump=button('T'+num(at),()=>show(r,near(r,at)))
          jump.dataset.tick=at
          if(prev!=null)jump.append(make('small','+'+num(at-prev)))
          cell.append(jump)
        }else{
          cell.textContent='未達'
          if(k===5)cell.append(make('small','止於 T'+num(last(r).tick)))
        }
        row.append(cell)
      }
      $('longRows').append(row);rows.set(r,row)
      const line=button(code(r),pick)
      line.dataset.run=r.id;line.style.setProperty('--tone',tone(r))
      $('longLines').append(line);lines.set(r,line)
    }
    function near(r,at){
      return r.samples.reduce((best,s)=>Math.abs(at-s.tick)<Math.abs(at-best.tick)?s:best)
    }
    function draw(){
      const w=chart.clientWidth,h=chart.clientHeight,dpr=Math.min(2,devicePixelRatio||1)
      if(!w||!h)return
      chart.width=Math.round(w*dpr);chart.height=Math.round(h*dpr)
      const c=chart.getContext('2d')
      c.scale(chart.width/w,chart.height/h)
      const field=$('longField').value,points=field==='upgrades'
      const limit=Math.max(1,...entries.map(r=>Math.max(...r.samples.map(s=>s[field]))))
      const step=points?Math.max(1000,Math.ceil(limit/40000)*10000):Math.ceil(limit/4)
      const top=points?Math.max(active.targets[5],limit):4*step
      const xmin=points?57:34,xmax=w-23,ymin=16,ymax=h-23
      const x=tick=>xmin+(xmax-xmin)*tick/maxTick,y=n=>ymax-(ymax-ymin)*n/top
      axis={xmin,xmax}
      c.font='11px Consolas,monospace';c.textAlign='right';c.textBaseline='middle'
      const grid=points?[0,3,4,5].map(k=>[active.targets[k],k]):[0,1,2,3,4].map(j=>[step*j,null])
      for(const [v,k] of grid){
        c.fillStyle='#334456';c.fillRect(xmin,y(v),xmax-xmin,1)
        c.fillStyle='#abc2d7';c.fillText(num(v),xmin-7,y(v))
        if(k&&w>=450){c.fillStyle='#89a8bf';c.fillText('RCL '+k,xmax,y(v)-8)}
      }
      c.textAlign='center'
      const count=w<400?3:w<700?5:8
      for(let j=0;j<=count;j++){
        const at=Math.round(maxTick*j/count)
        c.fillStyle='#abc2d7';c.fillText(num(at),x(at),h-7)
      }
      c.lineJoin='round'
      for(const r of [...entries.filter(r=>r!==active),active]){
        c.beginPath()
        for(const [i,s] of r.samples.entries())c[i?'lineTo':'moveTo'](x(s.tick),y(s[field]))
        c.strokeStyle=tone(r);c.globalAlpha=r===active?1:.73
        c.lineWidth=r===active?2.6:1.6;c.stroke()
      }
      c.globalAlpha=1;c.strokeStyle='#c9e3f7ba';c.setLineDash([3,4]);c.lineWidth=1
      c.beginPath();c.moveTo(x(sample.tick),ymin);c.lineTo(x(sample.tick),ymax);c.stroke()
      c.fillStyle=tone(active);c.setLineDash([]);c.strokeStyle='#102337';c.lineWidth=1.5
      c.beginPath();c.arc(x(sample.tick),y(sample[field]),4.8,0,Math.PI*2);c.fill();c.stroke()
    }
    function show(r,s){
      active=r;sample=s
      for(const o of entries){
        rows.get(o).classList.toggle('active',o===r)
        lines.get(o).setAttribute('aria-pressed',o===r)
      }
      timeline.min=r.samples[0].tick;timeline.max=last(r).tick;timeline.value=s.tick
      timeline.setAttribute('aria-valuetext','T'+num(s.tick))
      $('longTimeline').style.setProperty('--tone',tone(r))
      $('longClock').textContent=code(r)+' · T'+num(s.tick)
      const gap=Math.max(0,r.targets[5]-s.upgrades)
      $('longReadout').textContent='RCL '+s.level+' · 累計 '+num(s.upgrades)+' 點'+(gap?' · 距 RCL 5 還差 '+num(gap)+' 點':'')+' · 主房 '+num(s.home)+' 隻 · 鄰房 '+num(s.east)+' 隻'
      const replay=all.find(o=>o.id===r.id&&String(o.map)===String(r.seed))
      $('longReplay').hidden=!replay
      $('longReplay').textContent='看 '+code(r)+' 的 RCL 3 回放 ↑'
      $('longReplay').onclick=()=>{
        changeMap(String(r.seed),r.id)
        if(location.protocol!=='file:'){
          const url=new URL(location.href);url.searchParams.set('map',r.seed);url.hash=r.id
          history.replaceState(null,'',url)
        }
        $('runs').scrollIntoView({block:'start'})
      }
      draw()
    }
    timeline.oninput=()=>show(active,near(active,Number(timeline.value)))
    timeline.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
      e.preventDefault()
      const step=['ArrowRight','ArrowUp'].includes(e.key)?1:-1
      show(active,active.samples[active.samples.indexOf(sample)+step]||sample)
    }
    chart.onclick=e=>{
      const tick=maxTick*(e.offsetX-axis.xmin)/(axis.xmax-axis.xmin)
      show(active,near(active,tick))
    }
    $('longField').onchange=draw
    window.addEventListener('resize',draw)
    show(active,sample)
    if(location.hash==='#rcl5')requestAnimationFrame(()=>$('rcl5').scrollIntoView())
  }
  longDashboard()
})()
