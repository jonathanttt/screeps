function growth(){
  const cv=$('growthPlot'),slider=$('growthTime')
  const horizon=window.ECO.horizon
  const palette={open:'#62e0cb',center:'#a0b4c9',rush:'#fc897b',avoid:'#f3d775',split:'#83b2ff',dynamic:'#c7a0f5'}
  const styles={open:[],center:[3,5],rush:[],avoid:[8,5],split:[],dynamic:[5,3]}
  const times=[0,...runs[0].series.map(a=>a[0]).filter(t=>runs.every(r=>r.series.some(a=>a[0]===t)))]
  const blank=[0,0,0,0,0]
  const samples=runs.map(r=>new Map(r.series.map(a=>[a[0],a])))
  const at=(i,t)=>samples[i].get(t)||blank
  slider.min=1;slider.max=times.length-1;slider.step=1;slider.value=slider.max
  $('lateTitle').textContent='六場成長曲線'
  $('growthLast').textContent=isPreview?'最新':'T50,000'
  $('growthKey').replaceChildren(...runs.map(r=>{
    const el=button(rule(r),()=>request(r,times[+slider.value],true))
    el.style.setProperty('--series',palette[r.mode])
    if(styles[r.mode].length)el.className='dashed'
    return el
  }))
  const rounded=n=>n>=1e6?+(n/1e6).toFixed(2)+'M':n>=1000?+(n/1000).toFixed(1)+'k':fmt(n)
  let left,width
  function paint(){
    const side=$('growthSide').value,k=+$('growthMetric').value
    const tick=times[+slider.value],prior=times.filter(t=>t<=tick-10000).at(-1)||0
    const value=(i,t,key)=>{const row=at(i,t);return side==='all'?row[key]+row[key+1]:row[key+Number(side)]}
    const w=cv.clientWidth,h=cv.clientHeight
    if(!w||!h)return
    const g=fit(cv,w,h)
    left=50;width=w-left-21
    const top=14,bottom=h-26
    const peak=Math.max(1,...runs.map((r,i)=>value(i,horizon,k)))
    const grain=10**Math.floor(Math.log10(peak/4))
    const cap=Math.ceil(peak/(grain*2))*2*grain
    const X=t=>left+width*t/horizon,Y=n=>bottom-(bottom-top)*n/cap
    g.clearRect(0,0,w,h)
    g.font='11px Consolas,monospace';g.textBaseline='middle'
    for(let i=0;i<=4;i++){
      const n=cap*i/4,y=Y(n)
      g.fillStyle='#293b4d';g.fillRect(left,y,width,1)
      g.textAlign='right';g.fillStyle='#abc0d4';g.fillText(rounded(n),left-7,y)
    }
    const divisions=w<500?4:10
    g.textAlign='center'
    for(let j=0;j<=divisions;j++){
      const t=Math.round(horizon*j/divisions)
      g.fillText(rounded(t),X(t),h-10)
    }
    if(k===1){
      const goal=side==='all'?1170400:585200
      if(goal<cap){
        g.fillStyle='#92a6bf';g.fillRect(left,Y(goal),width,1)
        const label=side==='all'?'兩份 RCL 5 點數':'RCL 5'
        g.textAlign='left';g.fillText(label,left+4,Y(goal)-8)
      }
    }
    for(const [i,r] of runs.entries()){
      g.strokeStyle=palette[r.mode];g.lineWidth=2.3;g.setLineDash(styles[r.mode])
      g.beginPath()
      times.forEach((t,j)=>g[j?'lineTo':'moveTo'](X(t),Y(value(i,t,k))))
      g.stroke()
    }
    g.setLineDash([]);g.fillStyle='#dceafa99';g.fillRect(X(tick),top,1,bottom-top)
    runs.forEach((r,i)=>circle(g,X(tick),Y(value(i,tick,k)),3.4,palette[r.mode]))
    $('checkpoint').textContent='同一時點 · T'+fmt(tick)
    slider.setAttribute('aria-valuetext','T'+fmt(tick))
    $('pace').textContent='近段升級'
    $('gUp').textContent=k===1?'升級點 ↓':'升級點'
    $('gReturn').textContent=k===3?'遠礦回運 ↓':'遠礦回運'
    const rows=runs.map((r,i)=>({r,i,n:value(i,tick,k)})).sort((a,b)=>b.n-a.n)
    const max=Math.max(1,...runs.map((_,i)=>value(i,tick,1)))
    $('checkpointRows').replaceChildren(...rows.map(({r,i})=>{
      const row=by('tr'),name=by('td')
      name.append(button(rule(r),()=>request(r,tick,true)))
      const up=by('td'),line=by('div',null,'economy-line')
      for(const j of [0,1])if(side==='all'||j===Number(side)){
        const bar=by('i',null,sides[j])
        bar.style.width=(100*at(i,tick)[j+1]/max)+'%'
        line.append(bar)
      }
      up.append(by('span',fmt(value(i,tick,1))),line)
      row.append(name,up,by('td',fmt(value(i,tick,3))),by('td',fmt(value(i,tick,1)-value(i,prior,1))))
      row.dataset.id=idOf(r)
      row.classList.toggle('active',run?.id===r.id)
      return row
    }))
    const same=[]
    for(let i=0;i<runs.length;i++)for(let j=i+1;j<runs.length;j++)
      if(times.every(t=>value(i,t,k)===value(j,t,k)))same.push(rule(runs[i])+'與'+rule(runs[j]))
    $('lateNote').textContent=(same.length? '取樣曲線重合的組別有'+same.join('、')+'。':'')+
      '色條對應西北與東南的升級點。近段升級為 T'+fmt(prior+1)+' 至 T'+fmt(tick)+' 的增量。點策略名稱可跳到該時點的回放。'
  }
  slider.oninput=paint
  $('growthLast').onclick=()=>{slider.value=slider.max;paint()}
  $('growthMetric').onchange=$('growthSide').onchange=paint
  cv.onclick=e=>{
    const t=(e.clientX-cv.getBoundingClientRect().left-left)/width*horizon
    slider.value=times.reduce((i,x,j)=>j&&Math.abs(x-t)<Math.abs(times[i]-t)?j:i,1)
    paint()
  }
  window.addEventListener('resize',paint)
  paint()
}
