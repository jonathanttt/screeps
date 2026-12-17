;(() => {
  'use strict'
  const $ = id => document.getElementById(id)
  const runs = window.V3DATA?.runs
  if(!runs?.length){ $('lead').textContent='找不到實驗資料，請重新整理此頁。'; return }
  const colors=['#77ebc1','#ffbb64','#bca3ff','#62b9ff','#ee89b7','#c9d67d']
  const jobColors={m:'#ffbc5d',c:'#73c1ff',u:'#c29aff'}
  const fmt=new Intl.NumberFormat('en-US')
  const num=n=>n==null?'—':fmt.format(n)
  const end=r=>r.frames[r.frames.length-1].tick
  const limit=Math.ceil(Math.max(5200,...runs.map(end))/500)*500
  const best=runs.filter(r=>r.milestones.rcl3).sort((a,b)=>a.milestones.rcl3-b.milestones.rcl3)[0]
  const count=runs.filter(r=>r.milestones.rcl3<5000 && r.milestones.rcl3>0).length
  const v2=runs.find(r=>r.id==='v2')
  const select=$('run'), seek=$('seek'), room=$('room'), curve=$('curve')
  let run,index=0, clock=0, raf=0, previousTime=0, plot
  const make=(tag,text)=>{const el=document.createElement(tag); el.textContent=text;return el}
  function button(label,action) {
    const el=make('button',label)
    el.type='button';el.onclick=action
    return el
  }
  $('lead').textContent=runs.length+' 組策略中有 '+count+' 組在 5,000 tick 前升到 RCL 3。'
  if(best){
    const hit=best.milestones.rcl3
    $('lead').append(make('b',best.label+' 最快，耗時 '+num(hit)+' tick'))
    $('lead').append(v2 && v2.milestones.rcl3>hit?'，比 V2 提早 '+num(v2.milestones.rcl3-hit)+' tick。':'。')
  }
  $('runs').hidden=$('history').hidden=false
  $('rank').style.setProperty('--goal',500000/limit+'%')
  runs.forEach((r,i)=>{
    const option=make('option',r.label);option.value=r.id;select.append(option)
    const row=button('',()=>choose(r))
    const line=make('div','');line.className='row'
    const t=r.milestones.rcl3
    const timing=make('span',t?'T'+num(t):'未達');timing.className=t&&t<5000?'tick ok':'tick'
    line.append(make('span',r.label),timing)
    const track=make('div','');track.className='track'
    const mark=make('div','');mark.style.width=(t||end(r))/limit*100+'%'
    track.append(mark);row.append(line,track)
    const legend=button(r.label,()=>choose(r))
    for(const el of [row,legend]){
      el.style.setProperty('--tone',colors[i%colors.length]);el.dataset.run=r.id
    }
    $('rank').append(row);$('lines').append(legend)
  })
  function setup(canvas){
    const ratio=Math.min(2,devicePixelRatio||1),w=canvas.clientWidth,h=canvas.clientHeight
    if(canvas.width!==Math.round(w*ratio))canvas.width=Math.round(w*ratio)
    if(canvas.height!==Math.round(h*ratio))canvas.height=Math.round(h*ratio)
    const c=canvas.getContext('2d')
    c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,w,h)
    return {c,w,h}
  }
  function drawMap(f){
    const {c,w,h}=setup(room)
    // Keep original room coordinates and square tiles in the occupied part of W2N2.
    const size=Math.min(w/30,h/25)
    const X=x=>Math.round(w*.485+(x-25)*size), Y=y=>Math.round(h*.5+(y-25)*size)
    const gradient=c.createRadialGradient(w*.5,h*.53,0,w*.5,h*.53,w*.6)
    gradient.addColorStop(0,'#17343a');gradient.addColorStop(1,'#0a1722')
    c.fillStyle=gradient;c.fillRect(0,0,w,h)
    function disk(x,y,r,color,stroke=0){
      c.beginPath();c.arc(x,y,r,0,Math.PI*2)
      if(stroke){c.lineWidth=stroke;c.strokeStyle=color;c.stroke()}else{c.fillStyle=color;c.fill()}
    }
    function aura(x,y,color){
      const r=size*3.5,g=c.createRadialGradient(x,y,0,x,y,r)
      g.addColorStop(0,color+'55');g.addColorStop(1,color+'00')
      c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
    }
    function tag(x,y,text,color){
      const len=c.measureText(text).width+16
      x=Math.max(len/2+3,Math.min(w-len/2-3,x))
      c.beginPath();c.roundRect(x-len/2,y-11,len,22,5)
      c.fillStyle='#08131eee';c.fill();c.strokeStyle=color+'5c';c.lineWidth=1;c.stroke()
      c.fillStyle=color;c.fillText(text,x,y+1)
    }
    c.textAlign='center';c.textBaseline='middle'
    c.font='600 '+(w<420?11:13)+'px system-ui,sans-serif'
    for(let x=0;x<50;x++)for(let y=0;y<50;y++){
      const a=X(x),b=Y(y)
      if(a<0||a>w||b<0||b>h)continue
      c.fillStyle='#6289951a'
      c.fillRect(a-size/2,b-size/2,1,size)
      c.fillRect(a-size/2,b-size/2,size,1)
      if((x*13+y*17)%47===0){c.fillStyle='#78a9b43d';c.fillRect(a,b,2,2)}
    }
    const px=X(25),py=Y(25),ty=Y(34)
    aura(px,py,'#72f5db');aura(px,ty,'#c296ff')
    c.lineWidth=1;c.strokeStyle='#bd97fa60';c.setLineDash([3,4])
    c.strokeRect(px-size*3.5,ty-size*3.5,size*7,size*7);c.setLineDash([])
    disk(px,py,size*.68,'#071618');disk(px,py,size*.55,'#77ebc1',2);disk(px,py,size*.28,'#ecffff')
    c.save();c.translate(px,ty);c.rotate(Math.PI/4);c.fillStyle='#be9aff';c.fillRect(-size*.44,-size*.44,size*.88,size*.88);c.restore()
    for(const [x,y] of f.piles||[])disk(X(x),Y(y),size*.5,'#ffe598',2)
    for(const [x,y] of f.containers||[]){
      c.strokeStyle='#fb8955';c.lineWidth=2;c.strokeRect(X(x)-size*.55,Y(y)-size*.55,size*1.1,size*1.1)
    }
    for(const [x,y,k] of [[17,21,0],[35,18,1]]){
      const a=X(x),b=Y(y),color=k?'#58ead2':'#ffcb5e'
      aura(a,b,color)
      c.fillStyle=f.sources[k]?color:'#7c7163'
      c.fillRect(a-size*.44,b-size*.44,size*.88,size*.88)
      c.fillStyle='#ffffffb0';c.fillRect(a-size*.4,b-size*.4,size*.8,2)
      tag(a,b-2.65*size,(k?'遠礦 ':'近礦 ')+num(f.sources[k]),color)
    }
    const pop={m:0,c:0,u:0}
    for(const [name,x,y,energy] of f.dots){
      const k=name[0],a=X(x),b=Y(y)
      pop[k]++
      disk(a,b,size*.39,'#061420');disk(a,b,size*.3,jobColors[k])
      if(energy)disk(a,b,size*.14,'#ffffff')
    }
    tag(px+size*5,py,'基地 '+num(f.bank),'#90f3d8')
    tag(px+size*6,ty,'控制器','#ceb3ff')
    $('rcl').textContent='RCL '+num(f.rcl)
    const keys=[['礦工 '+pop.m,jobColors.m],['搬運 '+pop.c,jobColors.c],['升級 '+pop.u,jobColors.u],['地面能源','#ffe598'],['容器','#fb8955']]
    $('legend').replaceChildren(...keys.map(([label,tone],i)=>{
      const el=make('span',label);el.style.setProperty('--tone',tone)
      if(i>=3)el.className='hollow'
      return el
    }))
  }
  function prepareChart(){
    const {w,h}=setup(curve), key=$('field').value
    const layer=document.createElement('canvas')
    layer.width=curve.width;layer.height=curve.height
    const c=layer.getContext('2d');c.scale(layer.width/w,layer.height/h)
    let max=1
    for(const r of runs)for(const f of r.frames)if(f[key]!=null)max=Math.max(max,f[key])
    const step=Math.ceil(max/400)*100
    const x=t=>54+(w-79)*t/limit, y=n=>h-23-(h-54)*n/(4*step)
    c.font='12px Consolas,monospace';c.textAlign='right';c.textBaseline='middle'
    for(let i=0;i<=4;i++){
      const v=i*step;c.fillStyle='#324253';c.fillRect(54,y(v),w-79,1)
      c.fillStyle='#a2b5c8';c.fillText(num(v),45,y(v))
    }
    c.textAlign='center'
    const divisions=w<420?3:6
    for(let i=0;i<=divisions;i++){
      const tick=Math.round(i*limit/divisions);c.fillText(num(tick),x(tick),h-7)
    }
    c.setLineDash([3,4]);c.strokeStyle='#c9d7e7';c.beginPath()
    c.moveTo(x(5000),26);c.lineTo(x(5000),h-23);c.stroke();c.setLineDash([])
    c.fillStyle='#d5e4f5';c.fillText('T5000',x(5000),14)
    function trace(r){
      c.beginPath();let last,connected=false
      for(const f of r.frames){
        if(f[key]==null){connected=false;continue}
        if(connected)c.lineTo(x(f.tick),y(f[key]))
        else c.moveTo(x(f.tick),y(f[key]))
        last=f;connected=true
      }
      const color=colors[runs.indexOf(r)%colors.length]
      c.strokeStyle=color;c.lineWidth=r===run?2.7:1.5;c.globalAlpha=r===run?1:.6;c.stroke()
      if(last){c.fillStyle=color;c.beginPath();c.arc(x(last.tick),y(last[key]),3.5,0,Math.PI*2);c.fill()}
      c.globalAlpha=1
    }
    runs.filter(r=>r!==run).forEach(trace);trace(run)
    plot={layer,x,y,key}
  }
  function render(){
    const f=run.frames[index]
    drawMap(f)
    $('clock').textContent='T'+f.tick+' / '+end(run)
    seek.value=index;seek.setAttribute('aria-valuetext','T'+f.tick)
    const stored=f.containers?.reduce((n,r)=>n+r[2],0)??0
    const metrics=[['採礦量',f.harvested],['升級點數',f.upgrades],['能源損耗',f.loss],['孵化成本',f.spent],['建造點數',f.build],['容器存量',stored]]
    $('metrics').replaceChildren(...metrics.map(([label,v])=>{
      const el=make('div','');el.append(make('small',label),make('strong',num(v)));return el
    }))
    const {c,w,h}=setup(curve)
    c.drawImage(plot.layer,0,0,w,h)
    c.fillStyle='#ffffffa8';c.fillRect(plot.x(f.tick),26,1,h-47)
    if(f[plot.key]!=null){
      c.fillStyle=colors[runs.indexOf(run)%colors.length];c.beginPath();c.arc(plot.x(f.tick),plot.y(f[plot.key]),5,0,Math.PI*2);c.fill()
    }
  }
  function stop(){
    cancelAnimationFrame(raf);raf=0;$('play').textContent='播放'
  }
  function jump(i){
    stop();index=i;clock=run.frames[index].tick;render()
  }
  function nearest(t){
    const frames=run.frames
    return frames.reduce((best,f,i)=>Math.abs(t-f.tick)<Math.abs(t-frames[best].tick)?i:best,0)
  }
  function choose(r){
    stop();run=r;select.value=r.id
    document.querySelectorAll('[data-run]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.run===r.id)))
    $('description').textContent=r.description;$('name').textContent=r.label
    const m=r.milestones
    const items=[['開局',r.frames[0].tick],['RCL 2',m.rcl2],['容器',m.container],['RCL 3',m.rcl3]]
    $('jumps').replaceChildren(...items.filter(([,t])=>t!=null).sort((a,b)=>a[1]-b[1]).map(([label,t])=>button(label+' · T'+t,()=>jump(nearest(t)))))
    seek.max=r.frames.length-1;prepareChart();jump(r.frames.length-1)
  }
  function animate(t){
    clock+=Math.min(150,t-previousTime)*Number($('speed').value)/1000
    previousTime=t
    const old=index
    while(index<run.frames.length-1 && run.frames[index+1].tick<=clock)index++
    if(old!==index)render()
    if(index===run.frames.length-1)stop()
    else raf=requestAnimationFrame(animate)
  }
  $('play').onclick=()=>{
    if(raf)return stop()
    if(index===run.frames.length-1)jump(0)
    previousTime=performance.now();$('play').textContent='暫停';raf=requestAnimationFrame(animate)
  }
  select.onchange=()=>choose(runs.find(r=>r.id===select.value))
  seek.oninput=()=>jump(Number(seek.value))
  $('field').onchange=()=>{prepareChart();render()}
  curve.onclick=e=>{
    const x=e.clientX-curve.getBoundingClientRect().left
    jump(nearest((x-54)/(curve.clientWidth-79)*limit))
  }
  window.addEventListener('resize',()=>{prepareChart();render()})
  choose(runs.find(r=>r.id===location.hash.slice(1))||best||runs[0])
})()
