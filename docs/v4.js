'use strict'
;(()=>{
  const $=id=>document.getElementById(id)
  const fields=['order','docks','containers','buildAt','budget']
  const latin=n=>n.toLocaleString('en-US')
  const label=k=>({m:'礦',c:'搬',u:'升'})[k[0]]+(Number(k.slice(1))+1)
  const spawn=p=>p.order.filter(k=>k[0]!=='u'||Number(k.slice(1))<p.upgraders)
  const display=p=>p.docks.map(d=>'('+d.join(', ')+')').join('、')
  const match=p=>window.V4DATA.runs.find(r=>r.initial&&JSON.stringify(r.plan)===JSON.stringify(p))
  let job,rows,current,reference
  const download=(name,data,type)=>{
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([data],{type}))
    a.download=name
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),5000)
  }
  function detail(i){
    current=rows[i]
    const p=current.plan
    reference=match(p)
    $('samples').querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
    $('detail').innerHTML='<b>第 '+(i+1)+' 名 · 候選 #'+current.trial+'</b>　<span id="official"></span>'+
      '<p>交貨點 '+display(p)+'　·　'+(p.containers?p.containers+' 座容器，最早 T'+p.buildAt+' 開工':'不建容器')+
      '　·　'+p.upgraders+' 名升級工　·　T'+p.retireAt+' 停止補人</p>'+
      '<p>孵化順序　'+spawn(p).map(label).join(' → ')+'</p>'
    $('official').textContent=reference?'本機官方實測 '+latin(reference.milestones.rcl3)+' tick，預估'+(current.hit===reference.milestones.rcl3?'命中':(current.hit>reference.milestones.rcl3?'晚':'早')+latin(Math.abs(current.hit-reference.milestones.rcl3))+' tick'):'僅瀏覽器預估，這個計畫沒有對應實測。'
    $('actual').hidden=!reference
  }
  function finish(){
    if(job)job.terminate()
    job=null
    $('start').hidden=false
    $('stop').hidden=true
    fields.forEach(k=>$(k).disabled=false)
    $('buildAt').disabled=$('containers').value==='0'
  }
  function clear(){
    finish()
    $('options').hidden=true
    $('progress').textContent='準備搜尋，最多 '+$('budget').value+' 組'
  }
  fields.forEach(k=>$(k).onchange=clear)
  $('reset').onclick=()=>{
    for(const k of fields)$(k).value=k==='containers'?'auto':k==='budget'?'360':'0'
    clear()
  }
  $('stop').onclick=()=>{clear();$('progress').textContent='搜尋已停止'}
  $('start').onclick=()=>{
    clear()
    const config=Object.fromEntries(fields.map(k=>[k,$(k).value==='auto'?'auto':Number($(k).value)]))
    fields.forEach(k=>$(k).disabled=true)
    $('start').hidden=true
    $('stop').hidden=false
    $('progress').textContent='正在估算各組的升級時間…'
    const fail=()=>{finish();$('progress').textContent='載入搜尋程式失敗。請從 GitHub Pages 重新整理後再試。'}
    try{
      const task=job=new Worker('logistics.js')
      task.onerror=()=>{if(job===task)fail()}
      task.onmessage=({data})=>{
        if(job!==task)return
        if(data.error)return fail()
        if(!data.rows){$('progress').textContent='已測試 '+data.count+' / '+config.budget;return}
        rows=data.rows
        finish()
        $('progress').textContent='實際搜尋 '+rows.length+' 組 · '+rows.filter(r=>r.hit!==null).length+' 組預估可在 5,500 tick 內達標'
        $('options').hidden=false
        $('samples').replaceChildren(...rows.slice(0,5).map((r,i)=>{
          const b=document.createElement('button')
          b.innerHTML='<small>#'+(i+1)+' · '+(match(r.plan)?'有實測':'估算')+'</small><strong>'+(r.hit?latin(r.hit)+' tick':'未達標')+'</strong><small>'+r.plan.containers+' 座容器 · '+r.plan.upgraders+' 名升級工</small>'
          b.onclick=()=>detail(i)
          return b
        }))
        detail(0)
      }
      task.postMessage(config)
    }catch(e){fail()}
  }
  $('actual').onclick=()=>{
    if(!reference)return
    $('run').value=reference.id
    $('run').dispatchEvent(new Event('change'))
    $('runs').scrollIntoView({block:'start'})
  }
  $('download').onclick=()=>download('candidate-'+current.trial+'.json',JSON.stringify([{...current,id:'custom'}],null,2),'application/json')
  $('csv').onclick=()=>{
    const lines=['rank,trial,estimatedRCL3,officialRCL3,upgrades,containers,buildAt,nearX,nearY,farX,farY,upgraders,retireAt,order']
    rows.forEach(({trial,hit,plan:p,upgrades},i)=>lines.push([i+1,trial,hit??'',match(p)?.milestones.rcl3??'',upgrades,p.containers,p.buildAt,...p.docks.flat(),p.upgraders,p.retireAt,spawn(p).join(' ')].join(',')))
    download('v4-search.csv',lines.join('\r\n'),'text/csv')
  }
  $('archive').innerHTML='已驗證 '+window.V4DATA.total+' 組 V4 策略。<a download href="v4-results.csv">下載全部實測 CSV ↓</a>'
  clear()
  if(location.hash==='#search')$('search').scrollIntoView()
})()
