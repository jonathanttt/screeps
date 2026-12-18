;(()=>{
  'use strict'
  const $=id=>document.getElementById(id)
  const all=window.V7DATA?.runs||[]
  const mapName={ridge:'山脊與沼澤',plain:'平原'}
  const maps=Object.keys(mapName).filter(k=>all.some(r=>(r.map||'plain')===k&&r.baseline))
  let currentMap,runs,baseline,ranked,fastest
  const hit=r=>r.milestones.rcl3||null
  const end=r=>r.frames.at(-1).tick
  if(!maps.length||!window.RoomView){
    $('lead').textContent='找不到完整雙房實測紀錄，請重新整理頁面。'
    return
  }
  const fmt=new Intl.NumberFormat('en-US')
  const num=n=>n==null?'—':fmt.format(n)
  const code=r=>r.id==='f1'?'V6 F1':r.id.toUpperCase()
  const label=r=>r.label||code(r)
  const filters={mining:'mining',logistics:'logistics',roads:'roadPlan',reserve:'reserve'}
  const planText=r=>r===baseline?code(r)+' 同圖對照':Object.keys(filters).map(k=>r.plan[k]).join(' · ')
  const measurements=new Map(all.map(r=>[r,r.frames.find(f=>f.tick===2000)?.upgrades]))
  const score=r=>({rcl3:hit(r),reserved:r.milestones.reserved||null,upgrades:measurements.get(r)})[$('goal').value]
  const timingText=r=>({
    rcl3:hit(r)?'T'+num(hit(r)):'未達標',
    upgrades:num(measurements.get(r))+' 點',
    reserved:'T'+num(r.milestones.reserved)
  })[$('goal').value]
  const versus=(r,other=baseline)=>{
    if(!hit(r)||!hit(other))return ''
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
  let run,reference,customReference,index,clock,previous,raf=0,plot,filteredBest,lastV7,showTracks=true
  const colors=RoomView.colors
  const jobs={
    m:['礦工',colors.miner],c:['搬運',colors.carrier],u:['升級',colors.upgrader],
    rm:['遠端礦工','#f99557'],rc:['遠端搬運','#54f5d1'],rx:['自採自運','#c3ef6b'],rb:['道路工','#ffe98d'],
    ru:['增援升級','#f496ff'],r:['預約 CLAIM','#ff8abd']
  }
  const role=name=>name.startsWith('r-')?'r':name[0]==='r'?name.slice(0,2):name[0]
  const legend={}
  for(const [k,[text,tone]] of Object.entries({...jobs,
    road:['道路','#dba85f'],site:['施工中','#ffdc8c'],hollow:['地面能源',colors.pile]
  })){
    const el=make('span',text);el.style.setProperty('--tone',tone)
    el.className=k==='r'?'claim':k
    $('legend').append(el)
    if(k in jobs)legend[k]=el
  }

  // Both cameras use the actual tile coordinates, with the shared exit pinned
  // to the east edge of W2N2 and the west edge of W1N2.
  const boards=[
    {name:'W2N2',canvas:$('home'),controller:[25,34],sources:[[17,21],[35,18]]},
    {name:'W1N2',canvas:$('remote'),controller:[12,25],sources:[[4,21],[5,29]]}
  ]
  const gate=(side,x,y)=>x===(side?0:49)&&y>=23&&y<=27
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
    const full=$('view').value==='full',stacked=matchMedia('(max-width:760px)').matches
    const key=[w,h,dpr,full,stacked,currentMap].join('/')
    if(board.camera?.key===key&&board.camera.ground===run.terrain?.[side])return board.camera
    const layer=document.createElement('canvas')
    layer.width=canvas.width=Math.round(w*dpr)
    layer.height=canvas.height=Math.round(h*dpr)
    const c=layer.getContext('2d')
    c.scale(layer.width/w,layer.height/h)
    // Keep the alternative return routes at y=14 and the upgrade seats at
    // y=37 visible. Stacked mobile maps can zoom closer to the eastern mines.
    const eastCloseup=stacked&&side
    const size=full?Math.min(w,h)/50:Math.min(w/(side?22:38),h/(eastCloseup?18:25.5))
    const x0=side?0:w-50*size,y0=full?0:h/2-(eastCloseup?25.5:26)*size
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
    if(!side)glow(25,25,colors.spawn)
    board.sources.forEach(([x,y],i)=>glow(x,y,i?colors.far:colors.near))
    const edge=side?0:w
    c.fillStyle='#6af2d8';c.fillRect(edge-(side?0:2),Y(23)-size/2,2,5*size)
    c.strokeStyle='#bafff0';c.lineWidth=1.5
    for(const y of [24,26]){
      const dir=y===24?1:-1,a=X(side?0:49)
      c.beginPath();c.moveTo(a-dir*size*.26,Y(y)-size*.32)
      c.lineTo(a+dir*size*.2,Y(y));c.lineTo(a-dir*size*.26,Y(y)+size*.32);c.stroke()
    }
    board.camera={key,w,h,size,layer,x0,y0,X,Y,full,floor,ground:run.terrain?.[side]}
    return board.camera
  }
  const trailColors=['#76d6ff','#e09bff','#61efc8','#fe9fa8','#9cb3ff','#b8ef79']
  function steps(r,side,tick){
    const segments=new Map()
    for(const [i,track] of (r.tracks?.[side]||[]).entries()){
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
        segments.set(key,{x,y,a,b,t,color:trailColors[i%trailColors.length]})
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
    c.lineWidth=Math.max(1.45,Math.min(3,s*.19))
    for(const {x,y,a,b,t,color} of moves.values()){
      c.strokeStyle=color;c.globalAlpha=.35+.55*(1-(tick-t)/35)
      c.beginPath();c.moveTo(X(x),Y(y));c.lineTo(X(a),Y(b));c.stroke()
    }
    c.restore()
  }
  function drawRoom(side,f,pop){
    const board=boards[side],canvas=board.canvas,c=canvas.getContext('2d')
    const {w,h,layer,X,Y,size:s,full}=camera(side)
    c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
    c.drawImage(layer,0,0,w,h)
    const room=f.rooms[side]
    c.textAlign='center';c.textBaseline='middle'
    c.font='600 '+(w<425||full?11:13)+'px system-ui,sans-serif'
    function tag(x,y,text,tone){
      const length=c.measureText(text).width+12
      x=Math.min(w-length/2-4,Math.max(x,length/2+4));y=Math.min(h-12,Math.max(y,12))
      c.beginPath();c.roundRect(x-length/2,y-10,length,20,5)
      c.fillStyle='#08131eec';c.fill()
      c.lineWidth=1;c.strokeStyle=tone+'5e';c.stroke()
      c.fillStyle=tone;c.fillText(text,x,y+.5)
    }
    function disk(x,y,r,tone,stroke=0){
      c.beginPath();c.arc(X(x),Y(y),r,0,Math.PI*2)
      if(stroke){c.lineWidth=stroke;c.strokeStyle=tone;c.stroke()}
      else{c.fillStyle=tone;c.fill()}
    }
    function diamond(x,y,r,tone){
      c.save();c.translate(X(x),Y(y));c.rotate(Math.PI/4)
      c.fillStyle=tone;c.fillRect(-r,-r,2*r,2*r);c.restore()
    }
    if(!room){
      tag(w/2,h/2,'此場沒有鄰房紀錄','#b5c5d9')
      return
    }
    const buildings=room.structures||[]
    const roads=new Set(buildings.filter(d=>d[2]==='road').map(([x,y])=>y*50+x))
    for(const [x,y,k] of buildings){
      if(k==='road'){
        const radius=Math.max(1.9,s*.33)
        c.strokeStyle='#b38c55';c.lineWidth=2*radius;c.lineCap='round'
        for(const [dx,dy] of [[1,0],[0,1],[1,1],[-1,1]]){
          if(x+dx<0||x+dx>49||!roads.has((y+dy)*50+x+dx))continue
          c.beginPath();c.moveTo(X(x),Y(y));c.lineTo(X(x+dx),Y(y+dy));c.stroke()
        }
        c.fillStyle='#efbd69';c.fillRect(X(x)-s*.49,Y(y)-s*.49,s*.98,s*.98)
        c.fillStyle='#755430';c.fillRect(X(x)-s*.39,Y(y)-s*.14,s*.78,s*.28)
      }else if(k==='extension')disk(x,y,s*.38,colors.extension,1.5)
      else if(k==='constructionSite'||k==='site'){
        c.strokeStyle='#ffdc8c';c.lineWidth=1.5;c.setLineDash([3,2])
        c.strokeRect(X(x)-s*.45,Y(y)-s*.45,s*.9,s*.9);c.setLineDash([])
      }else if(k==='container'){
        c.strokeStyle=colors.container;c.lineWidth=2;c.strokeRect(X(x)-s*.44,Y(y)-s*.44,s*.88,s*.88)
      }
    }
    drawTrails(c,side,f.tick)
    for(const [x,y] of room.piles||[])disk(x,y,s*.5,colors.pile,1.6)
    if(!side){
      disk(25,25,s*.68,'#06171d');disk(25,25,s*.55,colors.spawn,2);disk(25,25,s*.28,'#ecffff')
      tag(X(25)-Math.max(s*5,40),Y(25)+s*2,'基地 '+num(f.bank),'#90f3d8')
    }
    const [tx,ty]=board.controller
    diamond(tx,ty,s*.45,colors.controller)
    if(side&&f.reservation>0)disk(tx,ty,s*.82,jobs.r[1],2)
    tag(X(tx)+s*3.8+40,Y(ty),side?'鄰房控制器':'主房控制器',side&&f.reservation>0?jobs.r[1]:'#ceb3ff')
    board.sources.forEach(([x,y],i)=>{
      const tone=i?colors.far:colors.near
      c.fillStyle=room.sources[i]?tone:'#7c7163';c.fillRect(X(x)-s*.44,Y(y)-s*.44,s*.88,s*.88)
      c.fillStyle='#ffffffb0';c.fillRect(X(x)-s*.4,Y(y)-s*.4,s*.8,Math.min(2,s*.22))
      const lift=Math.max(2.65*s,1.55*s+11)
      tag(X(x),Y(y)+(side&&i?lift:-lift),(side?'東礦 '+(i+1):i?'遠礦':'近礦')+' · '+num(room.sources[i]),tone)
    })
    for(const [name,x,y,energy] of room.dots){
      const k=role(name),tone=jobs[k]?.[1]||'#ffffff',radius=Math.max(2.5,s*.32)
      if(k in pop)pop[k]++
      disk(x,y,radius+1.25,'#061420')
      if(k==='r')diamond(x,y,radius,jobs.r[1])
      else disk(x,y,radius,tone)
      if(energy)disk(x,y,radius*.48,'#ffffff')
      if((k==='rc'||k==='rx')&&energy){
        const a=X(x)-radius-2,b=Y(y)
        c.fillStyle=tone;c.beginPath();c.moveTo(a,b-radius*.65)
        c.lineTo(a-radius,b);c.lineTo(a,b+radius*.65);c.fill()
      }
    }
    // Highlight isolated paving even when a truck covers the whole tile.
    if(roads.size&&roads.size<=3){
      c.save()
      c.strokeStyle='#ffd487';c.lineWidth=1.65;c.lineCap='square'
      c.shadowColor='#e8983e';c.shadowBlur=4
      const d=Math.max(6,s*.72)
      for(const pos of roads){
        const x=X(pos%50),y=Y(Math.floor(pos/50))
        c.beginPath()
        for(const dx of [-d,d])for(const dy of [-d,d]){
          c.moveTo(x+dx*.55,y+dy);c.lineTo(x+dx,y+dy);c.lineTo(x+dx,y+dy*.55)
        }
        c.stroke()
      }
      c.restore()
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
  const metricFields=['upgrades','harvested','remoteHarvest','returned','spent','build','roads','extensions','reservation']
  const metrics=metricFields.map(field=>{
    const tr=make('tr'),title=make('th',$('field').querySelector('[value="'+field+'"]').textContent)
    tr.dataset.field=field;title.scope='row'
    const cells=[make('td'),make('td')]
    tr.append(title,...cells);$('metrics').append(tr)
    return {field,cells}
  })
  const hint='點選方格查看座標與載量。主房東側出口 x49 ⇄ 鄰房西側出口 x0。'
  const buildings={road:'道路',extension:'擴充建築',constructionSite:'施工中',site:'施工中',container:'容器'}
  let inspected
  function inspect(f){
    if(!inspected){
      $('inspect').textContent=currentMap==='ridge'?'主房 x43、y25～26 的兩格沼澤是山口。留意哪些工人直接穿越，哪些繞過山脊兩端。點選方格查看座標與載量。':hint
      return
    }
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
    if(!side&&at(25,25))details.push('基地 '+num(f.bank))
    for(const [name,a,b,energy] of room.dots)if(at(a,b))details.push((jobs[role(name)]?.[0]||'工人')+' '+name+' 攜帶 '+num(energy))
    for(const [a,b,k,v] of room.structures||[])if(at(a,b))details.push((buildings[k]||k)+(k==='road'?'':' '+num(v)))
    for(const [a,b,energy] of room.piles||[])if(at(a,b))details.push('地面能源 '+num(energy))
    if(x===(side?0:49)&&y>=23&&y<=27)details.push('跨房出入口')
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
    $('reservation').textContent=f.reservation?'預約剩 '+num(f.reservation)+' tick':'未預約'
    $('reservation').classList.toggle('reserved',f.reservation>0)
    $('localHarvest').textContent=num(f.harvested-f.remoteHarvest)
    for(const k of ['remoteHarvest','returned','roads'])$(k).textContent=num(f[k])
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
    $('phase').textContent=hit(run)&&f.tick>hit(run)?'RCL 3 後延伸測試':'主房升級階段'
    $('reserveStatus').textContent='T'+num(f.tick)+'　已建 '+num(f.extensions)+' 座，容量 '+num(300+50*f.extensions)+'。'+
      (f.reservation?'鄰房預約還剩 '+num(f.reservation)+' tick。':pop.r?'預約者在場。':'鄰房尚未預約。')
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
  const events={start:'開局',firstCross:'出境',remoteStart:'東礦開採',firstReturn:'首次帶回',firstRoad:'首段路',target:'進度',
    rcl2:'RCL 2',rcl3:'RCL 3',firstExtension:'首座擴充',claimSpawn:'孵化 CLAIM',reserved:'預約',finish:'結束'}
  function setReference(other){
    reference=other
    $('referenceRun').value=other.id
    $('compare').textContent='看 '+code(other)+' 對照'
    $('delta').textContent=versus(run,other)
  }
  function choose(r,at=end(r),swap=false){
    const previousRun=run
    run=r;inspected=null
    const available=r.tracks?.some(room=>room.length)
    $('trails').disabled=!available
    $('trails').checked=!!available&&showTracks
    $('trailText').textContent=available?'近 35 tick 行走軌跡':'本場無逐 tick 軌跡'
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
    if(r!==baseline)lastV7=r
    if(swap&&customReference)customReference=previousRun
    if(customReference===r||customReference===baseline)customReference=null
    $('referenceRun').replaceChildren(...[baseline,...ranked].filter(o=>o!==r).map(o=>new Option(label(o),o.id)))
    setReference(swap?previousRun:customReference||(r===baseline?lastV7:baseline))
    $('run').value=r.id
    $('name').textContent=label(r)
    $('time').textContent=hit(r)?'RCL 3 · T'+num(hit(r)):'未到 RCL 3'
    $('description').textContent=r.description||''
    $('activePlan').textContent=planText(r)
    showBodies(r)
    $('stats').classList.toggle('reversed',r===baseline)
    for(const el of $('rank').children)el.setAttribute('aria-pressed',el.dataset.run===r.id)
    const ticks={start:r.frames[0].tick,target:2000,...r.milestones,finish:end(r)}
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
    const tick={rcl3:hit(r),reserved:r.milestones.reserved,upgrades:2000}[$('goal').value]
    choose(r,tick||end(r));$('runs').scrollIntoView({block:'start'})
  }
  function applyFilters(){
    const goal=$('goal').value
    const matches=ranked.filter(r=>Object.entries(filters).every(([k,id])=>!$(id).value||String(r.plan[k])===$(id).value)
      &&(goal==='rcl3'||score(r)!=null))
    // Stable sorting preserves measured order for RCL 3 ties. Never infer an
    // unrecorded reservation or substitute a nearby frame for the T2000 sample.
    if(goal!=='rcl3')matches.sort((a,b)=>goal==='upgrades'?score(b)-score(a):score(a)-score(b))
    filteredBest=matches.find(r=>score(r)!=null)
    $('actual').hidden=!filteredBest
    $('progress').replaceChildren()
    if(filteredBest){
      const ties=matches.filter(r=>score(r)===score(filteredBest)).length
      const metric={rcl3:'升到 RCL 3',upgrades:'T2,000 升級',reserved:'預約成功'}[goal]
      $('progress').append('符合 '+matches.length+' 組，',make('b',label(filteredBest)+' · '+metric+' '+timingText(filteredBest)),
        ties>1?'（共 '+ties+' 組並列）':'')
      $('winningPlan').textContent=planText(filteredBest)
    }else{
      $('progress').textContent=matches.length?'符合 '+matches.length+' 組，但主房都未達 RCL 3。':
        goal==='reserved'?'沒有符合條件且成功預約的實測紀錄。':'這批實測沒有符合的組合，請放寬篩選條件。'
      $('winningPlan').textContent=''
    }
    let place=0
    $('rank').replaceChildren(...matches.map((r,i)=>{
      if(!i||score(r)!==score(matches[i-1]))place=i+1
      const el=button('',()=>replay(r)),timing=make('span',timingText(r))
      timing.className='tick';el.dataset.run=r.id;el.style.setProperty('--tone','#77ebc1')
      timing.append(make('small',goal==='rcl3'?versus(r):hit(r)?'RCL 3 · T'+num(hit(r)):'未達 RCL 3'))
      el.setAttribute('aria-pressed',r===run)
      el.append(make('span',place+'　'+label(r)),make('small',planText(r)),timing)
      return el
    }))
    $('rank').scrollTop=0
    if(run){chart();render()}
  }
  for(const id of Object.values(filters))$(id).onchange=applyFilters
  $('goal').onchange=()=>{
    $('field').value=$('goal').value==='reserved'?'reservation':'upgrades'
    $('window').value='all'
    applyFilters()
  }
  $('reset').onclick=()=>{
    for(const id of Object.values(filters))$(id).value=''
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
  $('view').onchange=()=>{
    $('maps').classList.toggle('full',$('view').value==='full')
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
    runs=all.filter(r=>(r.map||'plain')===name)
    baseline=runs.find(r=>r.baseline)
    ranked=runs.filter(r=>r!==baseline).sort((a,b)=>(hit(a)??Infinity)-(hit(b)??Infinity))
    fastest=ranked.find(hit)
    lastV7=fastest||ranked[0]
    const count=ranked.filter(r=>hit(r)&&hit(r)<hit(baseline)).length
    $('lead').textContent=mapName[name]+'實測 '+ranked.length+' 組 V7，'+count+' 組比同圖 '+code(baseline)+' 更早升到 RCL 3。'
    if(fastest){
      const leaders=ranked.filter(r=>hit(r)===hit(fastest))
      const winners=leaders.length>1?leaders.map(code).join('、')+' 共 '+leaders.length+' 組並列最快':label(fastest)+' 最快'
      $('lead').append(make('b',winners+'，耗時 '+num(hit(fastest))+' tick'),'，'+versus(fastest)+'。')
    }
    $('filterTitle').textContent=mapName[name]+'實測篩選'
    for(const el of document.querySelectorAll('[data-map]')){
      el.setAttribute('aria-pressed',el.dataset.map===name)
      el.hidden=!maps.includes(el.dataset.map)
    }
    document.querySelector('.terrainKey .swamp').hidden=name==='plain'
    for(const [id,k] of [['showRoad','firstRoad'],['showReserve','reserved']]){
      const best=ranked.find(r=>r.milestones[k])
      $(id).hidden=!best
      $(id).onclick=()=>{const r=run.milestones[k]?run:best;choose(r,r.milestones[k])}
    }
    for(const [k,id] of Object.entries(filters)){
      $(id).replaceChildren(new Option('全部',''))
      for(const v of new Set(ranked.map(r=>r.plan[k])))$(id).append(new Option(v,v))
    }
    $('run').replaceChildren(...[...ranked,baseline].map(r=>new Option(label(r),r.id)))
    $('goal').value='rcl3';$('field').value='upgrades';$('window').value='all'
    applyFilters()
    const active=runs.find(r=>r.id===requested)||lastV7
    choose(active,name==='ridge'?'preview':end(active))
  }
  for(const el of document.querySelectorAll('[data-map]'))el.onclick=()=>{
    if(el.dataset.map===currentMap)return
    changeMap(el.dataset.map)
    if(location.protocol!=='file:'){
      const url=new URL(location.href);url.searchParams.set('map',currentMap);url.hash=''
      history.replaceState(null,'',url)
    }
  }
  const hash=location.hash.slice(1)
  const requested=new URLSearchParams(location.search).get('map')||hash
  const direct=all.find(r=>r.id===hash)
  changeMap(maps.includes(requested)?requested:(direct?.map||maps[0]),hash)
})()
