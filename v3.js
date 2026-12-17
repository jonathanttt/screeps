;(() => {
  'use strict'
  const $ = id => document.getElementById(id)
  const v4=!!window.V4DATA, goal=v4?3000:5000
  const runs = (window.V4DATA||window.V3DATA)?.runs
  if(!runs?.length){ $('lead').textContent='找不到實驗資料，請重新整理此頁。'; return }
  const colors=['#77ebc1','#ffbb64','#bca3ff','#62b9ff','#ee89b7','#c9d67d']
  const fmt=new Intl.NumberFormat('en-US')
  const num=n=>n==null?'—':fmt.format(n)
  const end=r=>r.frames[r.frames.length-1].tick
  const limit=Math.ceil(Math.max(goal+200,...runs.map(end))/500)*500
  const best=runs.filter(r=>r.milestones.rcl3).sort((a,b)=>a.milestones.rcl3-b.milestones.rcl3)[0]
  const count=runs.filter(r=>r.milestones.rcl3<goal && r.milestones.rcl3>0).length
  const v2=runs.find(r=>r.id===(v4?'v3direct':'v2'))
  const select=$('run'), seek=$('seek'), room=$('room'), curve=$('curve')
  let run,index=0, clock=0, raf=0, previousTime=0, plot
  const make=(tag,text)=>{const el=document.createElement(tag); el.textContent=text;return el}
  function button(label,action) {
    const el=make('button',label)
    el.type='button';el.onclick=action
    return el
  }
  $('lead').textContent=v4?'官方引擎實測 '+window.V4DATA.total+' 組。':runs.length+' 組策略中有 '+count+' 組在 '+num(goal)+' tick 前升到 RCL 3。'
  if(best){
    const hit=best.milestones.rcl3
    $('lead').append(make('b',best.label+' 最快，耗時 '+num(hit)+' tick'))
    $('lead').append(v2 && v2.milestones.rcl3>hit?'，比 '+(v4?'V3':'V2')+' 提早 '+num(v2.milestones.rcl3-hit)+' tick。':'。')
    if(v4&&hit>goal)$('lead').append('距離 '+num(goal)+' tick 還差 '+num(hit-goal)+' tick。')
  }
  $('runs').hidden=$('history').hidden=false
  $('rank').style.setProperty('--goal',goal*100/limit+'%')
  const focus=[best,v2,...['top1','bin1','bin2'].map(id=>runs.find(r=>r.id===id))]
  const tone=r=>colors[v4?(focus.includes(r)?focus.indexOf(r):5):runs.indexOf(r)%colors.length]
  runs.forEach((r,i)=>{
    const option=make('option',r.label);option.value=r.id;select.append(option)
    const row=button('',()=>choose(r))
    const line=make('div','');line.className='row'
    const t=r.milestones.rcl3
    const timing=make('span',t?'T'+num(t):'未達');timing.className=t&&t<goal?'tick ok':'tick'
    line.append(make('span',r.label),timing)
    const track=make('div','');track.className='track'
    const mark=make('div','');mark.style.width=(t||end(r))/limit*100+'%'
    track.append(mark);row.append(line,track)
    const legend=button(r.label,()=>choose(r))
    for(const el of [row,legend]){
      el.style.setProperty('--tone',tone(r));el.dataset.run=r.id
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
    const pop=RoomView.draw(room,f,run)
    const {miner,carrier,upgrader,pile,container}=RoomView.colors
    $('rcl').textContent='RCL '+num(f.rcl)
    const keys=[['礦工 '+pop.miner,miner],['搬運 '+pop.carrier,carrier],['升級 '+pop.upgrader,upgrader],['地面能源',pile],['容器',container]]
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
    c.moveTo(x(goal),26);c.lineTo(x(goal),h-23);c.stroke();c.setLineDash([])
    c.fillStyle='#d5e4f5';c.fillText('T'+goal,x(goal),14)
    function trace(r){
      c.beginPath();let last,connected=false
      for(const f of r.frames){
        if(f[key]==null){connected=false;continue}
        if(connected)c.lineTo(x(f.tick),y(f[key]))
        else c.moveTo(x(f.tick),y(f[key]))
        last=f;connected=true
      }
      const color=tone(r)
      c.strokeStyle=color;c.lineWidth=r===run?2.7:1.5;c.globalAlpha=r===run?1:.6;c.stroke()
      if(last){c.fillStyle=color;c.beginPath();c.arc(x(last.tick),y(last[key]),3.5,0,Math.PI*2);c.fill()}
      c.globalAlpha=1
    }
    runs.filter(r=>r!==run && (!v4||focus.includes(r))).forEach(trace);trace(run)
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
      c.fillStyle=tone(run);c.beginPath();c.arc(plot.x(f.tick),plot.y(f[plot.key]),5,0,Math.PI*2);c.fill()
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
  function orderText(p){
    const order=p.order.filter(j=>j[0]!=='u'||Number(j.slice(1))<p.upgraders)
    if(p.shuttleBank)order.splice(13,0,'c4')
    return '孵化順序　'+order.map(k=>({m:'礦',u:'升',c:'搬'})[k[0]]+(Number(k.slice(1))+1)).join(' → ')
  }
  function choose(r){
    stop();run=r;select.value=r.id
    document.querySelectorAll('[data-run]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.run===r.id)))
    if(v4)for(const el of $('lines').children)el.hidden=el.dataset.run!==r.id&&!focus.some(s=>s.id===el.dataset.run)
    $('description').textContent=r.description;$('name').textContent=r.label
    const m=r.milestones
    const items=[['開局',r.frames[0].tick],['目標',v4&&r.frames.some(f=>f.tick===3000)?3000:null],['RCL 2',m.rcl2],['容器',m.container],['RCL 3',m.rcl3]]
    $('jumps').replaceChildren(...items.filter(([,t])=>t!=null).sort((a,b)=>a[1]-b[1]).map(([label,t])=>button(label+' · T'+t,()=>jump(nearest(t)))))
    seek.max=r.frames.length-1;prepareChart();jump(r.frames.length-1)
    const plan=$('activePlan')
    if(plan)plan.textContent=r.plan?orderText(r.plan):'V3 直送版對照'
    if(v4){const active=$('rank').querySelector('[aria-pressed=true]');if(active)$('rank').scrollTop=active.offsetTop-$('rank').offsetTop-8}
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
