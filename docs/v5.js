;(()=>{
  'use strict'
  const $=id=>document.getElementById(id)
  const runs=window.V5DATA?.runs||[]
  const baseline=runs.find(r=>r.baseline||r.id==='s2')
  const hit=r=>r.milestones.rcl3||null
  const end=r=>r.frames.at(-1).tick
  const ranked=runs.filter(r=>r!==baseline).sort((a,b)=>(hit(a)??Infinity)-(hit(b)??Infinity))
  if(!baseline||!ranked.length||!window.RoomView){
    $('lead').textContent='找不到完整實測紀錄，請重新整理頁面。'
    return
  }
  const fastest=ranked.find(hit)
  const fmt=new Intl.NumberFormat('en-US')
  const num=n=>n==null?'—':fmt.format(n)
  const code=r=>r===baseline?'V4 S2':r.id.toUpperCase()
  const label=r=>r.label||code(r)
  const leads=['leadM','leadC','leadU']
  const filters=[...leads,'policy']
  const measured=new Map(ranked.map(r=>[r,r.frames.find(f=>f.tick===2500)]))
  const planText=r=>{
    const p=r.plan
    if(!p||leads.some(k=>p[k]==null))return r===baseline?'沿用 V4 原版孵化與補給規則。':''
    return '礦工提前 '+num(p.leadM)+'、搬運工提前 '+num(p.leadC)+'、升級工提前 '+num(p.leadU)+' tick · '+p.policy
  }
  const versus=r=>{
    if(r===baseline)return 'V4 S2 重測'
    if(!hit(r)||!hit(baseline))return ''
    const d=hit(baseline)-hit(r)
    return d?'比 V4 S2 '+(d>0?'快':'慢')+' '+num(Math.abs(d))+' tick':'與 V4 S2 同時達標'
  }
  function make(tag,text=''){
    const el=document.createElement(tag);el.textContent=text;return el
  }
  function button(text,fn){
    const el=make('button',text);el.type='button';el.onclick=fn;return el
  }
  const count=ranked.filter(r=>hit(r)&&hit(r)<3000).length
  $('lead').textContent='本機官方引擎實測 '+ranked.length+' 組 V5，'+count+' 組在 3,000 tick 前升到 RCL 3。'
  if(fastest){
    const leaders=ranked.filter(r=>hit(r)===hit(fastest))
    const winners=leaders.length>1?leaders.map(code).join('、')+' 共 '+leaders.length+' 組並列最快':label(fastest)+' 最快'
    $('lead').append(make('b',winners+'，耗時 '+num(hit(fastest))+' tick'),(versus(fastest)?'，'+versus(fastest):'')+'。')
  }
  for(const id of ['runs','search','history'])$(id).hidden=false

  const metricFields=['upgrades','vacant','hungry','born','harvested','spent','loss']
  const metrics=metricFields.map(field=>{
    const tr=make('tr'),title=make('th',$('field').querySelector('[value="'+field+'"]').textContent)
    const cells=[make('td'),make('td')]
    title.scope='row';tr.append(title,...cells);$('metrics').append(tr)
    return {field,cells}
  })
  const legend={}
  for(const [k,text] of Object.entries({miner:'礦工',carrier:'搬運',upgrader:'升級',pile:'地面能源',container:'容器'})){
    const el=make('span',text);el.style.setProperty('--tone',RoomView.colors[k])
    if(k==='pile'||k==='container')el.className='hollow'
    else legend[k]={el,text}
    $('legend').append(el)
  }
  const curve=$('curve'),seek=$('seek')
  let run,reference,index,clock,previous,raf=0,plot,filteredBest,lastV5=fastest||ranked[0]
  function nearest(r,t){
    return r.frames.reduce((closest,f,i)=>Math.abs(t-f.tick)<Math.abs(t-r.frames[closest].tick)?i:closest,0)
  }
  function chart(){
    const series=[...new Set([run,reference,fastest,filteredBest].filter(Boolean))]
    const field=$('field').value,zoom=$('window').value==='renew'
    const from=zoom?1300:0,to=zoom?2100:Math.ceil(Math.max(3100,...series.map(end))/500)*500
    const w=curve.clientWidth,h=curve.clientHeight,dpr=Math.min(2,devicePixelRatio||1)
    const layer=document.createElement('canvas')
    layer.width=curve.width=Math.round(w*dpr);layer.height=curve.height=Math.round(h*dpr)
    const c=layer.getContext('2d');c.scale(layer.width/w,layer.height/h)
    let max=1
    for(const r of series)for(const f of r.frames)if(f.tick<=to&&f[field]!=null)max=Math.max(max,f[field])
    const step=Math.ceil(max/4)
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
    const mark=zoom?1500:3000
    c.setLineDash([3,4]);c.strokeStyle='#afc2d2';c.beginPath()
    c.moveTo(x(mark),25);c.lineTo(x(mark),h-23);c.stroke();c.setLineDash([])
    c.fillStyle='#c4d5e8';c.fillText('T'+mark,x(mark),14)
    const tones=['#77ebc1','#ffbb64','#bc9aff','#67bef8']
    const tone=r=>r===baseline?tones[1]:r===run||run===baseline&&r===reference?tones[0]:r===fastest?tones[2]:tones[3]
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
      if(r===baseline)c.setLineDash([5,3])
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
  function render(){
    const f=run.frames[index]
    const pop=RoomView.draw($('room'),f,run)
    for(const k in legend)legend[k].el.textContent=legend[k].text+' '+pop[k]
    $('rcl').textContent='RCL '+num(f.rcl)
    $('clock').textContent='T'+f.tick+' / '+end(run)
    seek.value=index;seek.setAttribute('aria-valuetext','T'+f.tick)
    // Compare only actual observations. After a run ends, its last frame is
    // labelled with its own timestamp and is never treated as a later sample.
    const other=reference.sameTick?.[f.tick]||reference.frames[nearest(reference,f.tick)]
    $('selected').replaceChildren(code(run),make('small','T'+num(f.tick)))
    $('reference').replaceChildren(code(reference),make('small','T'+num(other.tick)))
    $('note').textContent=other.tick===f.tick?'兩組顯示同一 tick 的實測數字。':
      f.tick>end(reference)?code(reference)+' 已結束，右欄顯示該場最後一筆。':'右欄顯示時間最接近的實測紀錄。'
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
  function choose(r){
    run=r
    if(r!==baseline)lastV5=r
    reference=r===baseline?lastV5:baseline
    $('run').value=r.id
    $('compare').textContent='看 '+code(reference)+' 對照'
    $('name').textContent=label(r)
    $('time').textContent=hit(r)?'T'+num(hit(r)):'未到 RCL 3'
    $('delta').textContent=versus(r)
    $('description').textContent=r.description||''
    $('activePlan').textContent=planText(r)
    $('stats').classList.toggle('reversed',r===baseline)
    $('changes').replaceChildren()
    for(const group of [r,reference]){
      const a=group.frames.find(f=>f.tick===1500),b=group.frames.find(f=>f.tick===2000)
      if(!a||!b||['vacant','hungry','born'].some(k=>a[k]==null||b[k]==null))continue
      const p=make('p')
      p.style.setProperty('--tone',group===baseline?'#ffbb64':'#77ebc1')
      p.append(make('b',code(group)),'　缺位 '+num(b.vacant-a.vacant)+' 人次，空手 '+num(b.hungry-a.hungry)+' 人次，新增 '+num(b.born-a.born)+' 筆孵化單。')
      $('changes').append(p)
    }
    $('turnover').hidden=$('changes').childElementCount!==2
    for(const el of $('rank').children)el.setAttribute('aria-pressed',el.dataset.run===r.id)
    const milestones=[['開局',r.frames[0].tick],['RCL 2',r.milestones.rcl2],['觀察換代',1500],
      ['補給',2000],['比較',2500],['門檻',3000],hit(r)?['RCL 3',hit(r)]:['結算',end(r)]]
    const seen=new Set()
    $('jumps').replaceChildren()
    for(const [text,t] of milestones.filter(([,t])=>t&&t<=end(r)).sort((a,b)=>a[1]-b[1])){
      const i=nearest(r,t)
      if(seen.has(i))continue
      seen.add(i);$('jumps').append(button(text+' · T'+r.frames[i].tick,()=>jump(i)))
    }
    seek.max=r.frames.length-1;chart();jump(r.frames.length-1)
  }
  function replay(r){
    choose(r)
    if($('goal').value!=='rcl3')jump(nearest(r,2500))
    $('runs').scrollIntoView({block:'start'})
  }
  function applyFilters(){
    const goal=$('goal').value,byTime=goal==='rcl3'
    const score=r=>byTime?hit(r):measured.get(r)?.[goal]
    const objective=r=>(goal==='hungry'?'空手 ':'缺位 ')+num(score(r))+' 人次'
    const matches=ranked.filter(r=>filters.every(k=>!$(k).value||String(r.plan[k])===$(k).value))
    // The initial chronological order supplies the tie-break for the other
    // goals. Never substitute a nearby or extrapolated sample for T2500.
    if(!byTime)matches.sort((a,b)=>(score(a)??Infinity)-(score(b)??Infinity))
    filteredBest=matches.find(r=>score(r)!=null)
    $('actual').hidden=!filteredBest
    $('progress').replaceChildren()
    if(filteredBest){
      const ties=matches.filter(r=>score(r)===score(filteredBest)&&hit(r)===hit(filteredBest)).length
      const timing=hit(filteredBest)?'RCL 3 · T'+num(hit(filteredBest)):'未達 RCL 3'
      const bestText=byTime?timing:'T2,500 '+objective(filteredBest)+' · '+timing
      $('progress').append('符合 '+matches.length+' 組，',make('b',label(filteredBest)+' · '+bestText),
        ties>1?'（共 '+ties+' 組並列）':'')
      $('winningPlan').textContent=planText(filteredBest)
    }else{
      $('progress').textContent=matches.length?'符合 '+matches.length+' 組，但沒有這項目標的實測紀錄。':'這批實測沒有符合的組合，請放寬篩選條件。'
      $('winningPlan').textContent=''
    }
    let place=0
    $('rank').replaceChildren(...matches.map((r,i)=>{
      if(!i||score(r)!==score(matches[i-1])||hit(r)!==hit(matches[i-1]))place=i+1
      const el=button('',()=>replay(r)),timing=make('span',hit(r)?'T'+num(hit(r)):'未達標')
      if(!byTime)timing.prepend(make('small',objective(r)))
      timing.className='tick';el.dataset.run=r.id;el.style.setProperty('--tone','#77ebc1')
      el.setAttribute('aria-pressed',r===run)
      el.append(make('span',place+'　'+label(r)),make('small',planText(r)),timing)
      return el
    }))
    $('rank').scrollTop=0
    if(run){chart();render()}
  }
  for(const k of filters){
    const values=[...new Set(ranked.map(r=>r.plan[k]))]
    if(k!=='policy')values.sort((a,b)=>a-b)
    $(k).append(new Option('全部',''))
    for(const v of values)$(k).append(new Option(k==='policy'?v:num(v)+' tick',v))
    $(k).onchange=applyFilters
  }
  $('goal').onchange=()=>{
    const goal=$('goal').value
    $('field').value=goal==='rcl3'?'upgrades':goal
    $('window').value='all';applyFilters()
  }
  $('reset').onclick=()=>{
    for(const k of filters)$(k).value=''
    $('goal').value='rcl3';$('goal').onchange()
  }
  $('actual').onclick=()=>replay(filteredBest)
  $('compare').onclick=()=>choose(reference)
  for(const r of [...ranked,baseline])$('run').append(new Option(label(r),r.id))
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
  applyFilters()
  choose(runs.find(r=>r.id===location.hash.slice(1))||lastV5)
})()
