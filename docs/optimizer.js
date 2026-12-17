// The simulator's current inputs remain untouched until a candidate is applied.
;(()=>{
  const dialog=$('optDialog')
  const options=['goal','budget','optTicks'].map($)
  let task,source,goal,output,chosen,undo
  const rcl=()=>typeof goal==='number'
  const unit=()=>goal==='harvest'?'能源':'升級點'
  const score=row=>rcl()?(row.hit===null?'未達標':num(row.hit)+' tick'):num(goal==='harvest'?row.harvested:row.upgrades)
  const brief=row=>rcl()?(row.hit===null?num(row.upgrades)+' 點':num(row.hit)):score(row)
  const subtitle=row=>rcl()?(row.hit===null?'累計 '+num(row.upgrades)+' 升級點':'首次升到 RCL '+goal):'累計'+unit()
  const total=c=>sum(keys.map(k=>c.roles[k].count))
  function statusOfSearch(state,message){
    $('optStatus').dataset.state=state
    $('optStatus').textContent=message
  }
  function stop(){
    task?.terminate()
    task=null
    options.forEach(el=>el.disabled=false)
    $('startSearch').hidden=false
    $('cancelSearch').hidden=true
  }
  function clear(){
    stop()
    output=null
    const value=$('goal').value
    goal=Number(value)||value
    $('optResults').hidden=$('candidates').hidden=$('optFooter').hidden=true
    $('progress').max=+$('budget').value
    $('progress').value=0
    $('optGuide').textContent=rcl()
      ? '以首次達到 RCL '+goal+' 的 tick 排名，越早越好。未達標的配置依累計升級點數排列。'
      :'每組跑完 '+num(+$('optTicks').value)+' tick，比較累計'+unit()+'，越多越好。'
    statusOfSearch('idle','將測試 '+$('budget').value+' 組，包含目前配置')
    $('startSearch').textContent='開始搜尋'
  }
  function showPair(base,best){
    $('optResults').hidden=false
    $('baseScore').textContent=score(base)
    $('baseSub').textContent=subtitle(base)
    $('winnerHit').textContent=score(best)
    $('winnerHit').dataset.tick=best.hit??''
    $('winSub').textContent=subtitle(best)
    $('bestLabel').textContent=rcl()&&!best.hit?'進度最高':'本次最佳'
    let msg
    if(rcl()&&!best.hit){
      msg='上限內尚未達標。進度最高的配置累計 '+num(best.upgrades)+' 點，距離目標還差 '+num((goal===2?200:source.level===1?45200:45000)-best.upgrades)+' 點。'
    }else if(rcl()&&!base.hit){
      msg='目前配置在 '+num(source.ticks)+' tick 內未達標，搜尋找到的最快配置在第 '+num(best.hit)+' tick 達標。'
    }else{
      const value=row=>rcl()?row.hit:goal==='harvest'?row.harvested:row.upgrades
      const delta=rcl()?value(base)-value(best):value(best)-value(base)
      const pct=value(base)?'（'+(delta/value(base)*100).toFixed(1)+'%）':''
      msg=delta===0?'最佳成績與目前配置相同。':rcl()?'比目前配置早 '+num(delta)+' tick 達標'+pct+'。':'比目前配置多 '+num(delta)+' '+unit()+pct+'。'
    }
    $('comparisonText').textContent=msg
  }
  function showPlan(i){
    chosen=i
    const row=output.rows[i], c=row.config
    $('ranking').querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',i===j))
    $('planName').textContent='第 '+(i+1)+' 名 · '+total(c)+' 隻'
    $('planSplit').textContent='近礦 '+c.near+' / 遠礦 '+(c.roles.miner.count-c.near)
    const td=(val,diff)=>'<td class="'+(diff?'diff':'')+'">'+val+'</td>'
    $('plan').tBodies[0].innerHTML=keys.map(k=>{
      const r=c.roles[k],old=source.roles[k]
      return '<tr class="'+(!r.count?'inactive':'')+'"><td style="color:'+roles[k][1]+'">'+roles[k][0]+'</td>'+
        td(old.count+' → '+r.count,old.count!==r.count)+
        r.body.slice(0,3).map((n,j)=>td(n,old.body[j]!==n)).join('')+td(num(cost(r)),false)+'</tr>'
    }).join('')
    const extra=keys.filter(k=>c.roles[k].body.slice(3).some(Boolean)).map(k=>
      roles[k][0]+' '+c.roles[k].body.map((n,i)=>n&&i>2?parts[i]+' × '+n:'').filter(Boolean).join('、'))
    $('planNote').textContent='整隊造價 '+num(row.cost)+' 能源。'+(extra.length?'額外部件包含 '+extra.join('，')+'。':'')+
      (!c.roles.builder.count&&c.level<8?'建築工為 0，這組不會建造新的擴充。':'')+
      (goal===3?' '+referenceText(c,row.hit):'')
    $('applyHint').textContent='第 '+(i+1)+' 名 · '+score(row)+'，套用後重跑 '+num(c.ticks)+' tick。'
    $('applyBest').textContent='套用第 '+(i+1)+' 名'
  }
  function ready(report){
    stop()
    output=report
    $('progress').value=report.rows.length
    const n=report.rows.length
    statusOfSearch('done','已測試 '+n+' 組'+(rcl()?' · '+report.hits+' 組達標':' · 搜尋完成'))
    $('startSearch').textContent='重新搜尋'
    showPair(report.baseline,report.rows[0])
    $('candidates').hidden=$('optFooter').hidden=false
    $('ranking').innerHTML=report.rows.slice(0,5).map((row,i)=>
      '<button data-rank="'+i+'"><small>#'+(i+1)+' '+(rcl()?(row.hit?'tick':'未達標'):unit())+'</small>'+brief(row)+'</button>').join('')
    showPlan(0)
  }
  function fail(message){
    stop()
    statusOfSearch('error',message)
  }
  function openSearch(){
    playback(false)
    source=structuredClone(cfg)
    for(const item of $('goal').options)item.disabled=Number(item.value)<=cfg.level
    if($('goal').selectedOptions[0]?.disabled)$('goal').value=cfg.level>=3?'harvest':'3'
    if(!output||encode({...source,ticks:+$('optTicks').value})!==encode(output.baseline.config))clear()
    $('optIntro').textContent='固定從 RCL '+cfg.level+' 開始，嘗試不同身體、職業人數與分礦比例。搜尋在瀏覽器執行，套用前不會改動你的配置。'
    dialog.showModal()
    dialog.scrollTop=0
  }
  $('optimize').onclick=openSearch
  if(new URLSearchParams(location.search).has('optimize')&&!location.hash)openSearch()
  options.forEach(el=>el.onchange=clear)
  $('startSearch').onclick=()=>{
    clear()
    source.ticks=+$('optTicks').value
    $('startSearch').hidden=true
    $('cancelSearch').hidden=false
    options.forEach(el=>el.disabled=true)
    const budget=+$('budget').value
    statusOfSearch('running','正在評估目前配置…')
    try{
      const job=task=new Worker('search-worker.js?v=3')
      job.onmessage=({data})=>{
        if(task!==job)return
        if(data.error)return fail(data.error)
        if(data.result)return ready(data.result)
        const {count,hits,baseline,best}=data.progress
        $('progress').value=count
        statusOfSearch('running','搜尋中 '+count+' / '+budget+(rcl()?' · '+hits+' 組達標':''))
        showPair(baseline,best)
      }
      job.onerror=()=>{if(job===task)fail('搜尋載入失敗，請重新整理後再試。')}
      job.postMessage({config:source,goal,budget})
    }catch(e){fail(e.message)}
  }
  $('cancelSearch').onclick=()=>{
    clear()
    statusOfSearch('cancelled','已停止，保留目前配置')
  }
  $('closeOpt').onclick=()=>dialog.close()
  dialog.onclose=()=>{if(task)clear()}
  $('ranking').onclick=e=>{
    const b=e.target.closest('button')
    if(b)showPlan(+b.dataset.rank)
  }
  $('applyBest').onclick=()=>{
    if(!output)return
    undo=structuredClone(cfg)
    const row=output.rows[chosen]
    cfg=structuredClone(row.config)
    dialog.close()
    $('metric').value=goal==='harvest'?'harvested':'upgrades'
    $('applied').dataset.key=encode(cfg)
    $('applied').querySelector('span').textContent='已套用第 '+(chosen+1)+' 名 · '+$('goal').selectedOptions[0].textContent+' · '+score(row)
    $('applied').hidden=false
    refresh()
    run(false,true)
    $('applied').scrollIntoView({block:'center'})
  }
  $('undoOpt').onclick=()=>{
    cfg=structuredClone(undo)
    $('applied').hidden=true
    refresh()
    run(false)
  }
  $('optCSV').onclick=()=>{
    const rows=[['rank','trial','goal','startLevel','tickLimit','hitTick','upgradesAtStop','harvestAtStop','near','far','teamCost',...keys.flatMap(k=>[k+'Count',...parts.map(p=>k+'_'+p)])]]
    output.rows.forEach((r,i)=>{
      const c=r.config
      rows.push([i+1,r.trial,goal,c.level,c.ticks,r.hit??'',r.upgrades,r.harvested,c.near,c.roles.miner.count-c.near,r.cost,
        ...keys.flatMap(k=>[c.roles[k].count,...c.roles[k].body])])
    })
    const a=document.createElement('a')
    a.download='screeps-search-'+goal+'-'+output.rows.length+'.csv'
    a.href=URL.createObjectURL(new Blob([rows.map(row=>row.join(',')).join('\r\n')],{type:'text/csv'}))
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  }
})()
