// Comparison runs share a sampling schedule. All views read the same frame.
function createReplay({mining=false, fields}) {
  const $=id=>document.getElementById(id)
  const seek=$(mining?'pos':'slider'), curve=$(mining?'plot':'line')
  const num=n=>n.toLocaleString('en-US')
  const tones=mining?['#ffbb64','#77ebc1','#bca3ff']:['#ffbb64','#77ebc1']
  const roles={miner:'礦工',carrier:'搬運',upgrader:'升級',harvester:'採集',builder:'建造'}
  const structures={pile:'地面能源',container:'容器',constructionSite:'工地',extension:'擴充建築'}
  function make(tag,text='',tone){
    const el=document.createElement(tag)
    el.textContent=text
    if(tone)el.style.setProperty('--tone',tone)
    return el
  }
  function key(k,text){
    const el=make('span',text,RoomView.colors[k])
    if(k in structures)el.className='hollow'
    return el
  }
  $('legend').replaceChildren(...Object.entries(structures).map(([k,label])=>key(k,label)))
  let runs, cards, rows, index, selected=0, clock, raf=0, previous=0, plot

  function prepareChart(){
    const w=curve.clientWidth,h=curve.clientHeight,ratio=Math.min(2,devicePixelRatio||1)
    const layer=document.createElement('canvas')
    layer.width=curve.width=Math.round(w*ratio)
    layer.height=curve.height=Math.round(h*ratio)
    const c=layer.getContext('2d'),field=$('metric').value
    const limit=runs[0].stats.tick
    let max=1
    for(const r of runs)for(const f of r.frames)max=Math.max(max,f[field])
    const step=Math.ceil(max/4)
    const x=t=>54+(w-79)*t/limit, y=n=>h-23-(h-38)*n/(4*step)
    c.scale(layer.width/w,layer.height/h)
    c.font='12px Consolas,monospace';c.textAlign='right';c.textBaseline='middle'
    for(let i=0;i<=4;i++){
      const n=i*step
      c.fillStyle='#324253';c.fillRect(54,y(n),w-79,1)
      c.fillStyle='#a2b5c8';c.fillText(num(n),45,y(n))
    }
    c.textAlign='center'
    const divisions=w<420?3:5
    for(let i=0;i<=divisions;i++){
      const tick=Math.round(i*limit/divisions)
      c.fillText(num(tick),x(tick),h-7)
    }
    runs.forEach((r,i)=>{
      c.beginPath();c.strokeStyle=tones[i];c.lineWidth=2.3
      c.setLineDash(i===2?[5,4]:[])
      for(const f of r.frames)c.lineTo(x(f.tick),y(f[field]))
      c.stroke()
    })
    plot={layer,x,y,field,w,h}
  }
  function drawChart(tick){
    const {layer,x,y,field,w,h}=plot
    const c=curve.getContext('2d')
    c.setTransform(curve.width/w,0,0,curve.height/h,0,0)
    c.clearRect(0,0,w,h);c.drawImage(layer,0,0,w,h)
    c.fillStyle='#ffffffa8';c.fillRect(x(tick),8,1,h-30)
    runs.forEach((r,i)=>{
      c.fillStyle=tones[i];c.beginPath()
      c.arc(x(tick),y(r.frames[index][field]),4,0,Math.PI*2);c.fill()
    })
  }
  function render(){
    const tick=runs[0].frames[index].tick
    seek.value=index;seek.setAttribute('aria-valuetext','T'+tick)
    $('at').textContent='T'+num(tick)
    $('time').textContent='T'+tick+' / '+runs[0].stats.tick
    runs.forEach((r,i)=>{
      const f=r.frames[index],card=cards[i]
      if(card.canvas.clientWidth){
        const counts=RoomView.draw(card.canvas,f,card.view)
        for(const role in roles)card.pop[role].textContent=roles[role]+' '+counts[role]
      }
      rows.forEach(({field,cells})=>{
        cells[i].textContent=typeof field==='function'?field(f):num(f[field])
      })
    })
    drawChart(tick)
  }
  function stop(){
    cancelAnimationFrame(raf);raf=0;$('play').textContent='播放'
  }
  function jump(i){
    stop();index=i;clock=runs[0].frames[index].tick;render()
  }
  function animate(t){
    clock+=Math.min(200,t-previous)*Number($('speed').value)/1000
    previous=t
    const frames=runs[0].frames, old=index
    while(index<frames.length-1 && frames[index+1].tick<=clock)index++
    if(old!==index)render()
    if(index===frames.length-1)stop()
    else raf=requestAnimationFrame(animate)
  }
  function choose(i){
    selected=i
    cards.forEach(({article,button},j)=>{
      article.classList.toggle('current',i===j)
      button.setAttribute('aria-pressed',i===j)
    })
  }
  function load(group,names,events){
    stop();runs=group
    const frames=runs[0].frames
    seek.max=frames.length-1
    $('cards').replaceChildren();$('tabs').replaceChildren();$('lines').replaceChildren()
    const head=make('tr');head.append(make('th','指標'))
    cards=runs.map((r,i)=>{
      const tone=tones[i],name=names[i]
      const article=make('article','',tone), title=make('h2',name)
      const box=make('div'),canvas=make('canvas')
      box.className='map'
      canvas.id=(mining?'room':'m')+i;canvas.setAttribute('aria-label',name+' 地圖')
      box.append(canvas)
      const legend=make('div'),pop={}
      legend.className='population'
      for(const k in roles){pop[k]=key(k,'');legend.append(pop[k])}
      article.append(title,box,legend);$('cards').append(article)
      const button=make('button',name,tone)
      button.onclick=()=>{choose(i);render()}
      $('tabs').append(button)
      const th=make('th',name,tone);th.scope='col';head.append(th)
      $('lines').append(make('span',name,tone))
      return {article,canvas,pop,button,view:{...r,showRcl:true}}
    })
    choose(selected)
    const table=$('values');table.replaceChildren(head)
    rows=fields.map(([label,field])=>{
      const row=make('tr'),title=make('th',label)
      title.scope='row';row.append(title)
      const cells=runs.map(()=>make('td'))
      row.append(...cells);table.append(row)
      return {field,cells}
    })
    const items=[['開局',frames[0].tick],...events,['結算',frames.at(-1).tick]]
    $('jumps').replaceChildren(...items.filter(([,tick])=>tick>0).sort((a,b)=>a[1]-b[1]).map(([label,tick])=>{
      const btn=make('button',label+' · T'+tick)
      btn.onclick=()=>jump(frames.findIndex(f=>f.tick>=tick))
      return btn
    }))
    prepareChart();jump(frames.length-1)
  }
  $('play').onclick=()=>{
    if(raf)return stop()
    if(index===runs[0].frames.length-1)jump(0)
    previous=performance.now();$('play').textContent='暫停';raf=requestAnimationFrame(animate)
  }
  $('metric').onchange=()=>{prepareChart();render()}
  seek.oninput=()=>jump(Number(seek.value))
  curve.onclick=e=>{
    const t=(e.clientX-curve.getBoundingClientRect().left-54)/(curve.clientWidth-79)*runs[0].stats.tick
    const frames=runs[0].frames
    jump(frames.reduce((best,f,i)=>Math.abs(f.tick-t)<Math.abs(frames[best].tick-t)?i:best,0))
  }
  window.addEventListener('resize',()=>{prepareChart();render()})
  return load
}
