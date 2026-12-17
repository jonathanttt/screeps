'use strict'
const $ = id => document.getElementById(id)
const num = n => n.toLocaleString('en-US')
const paths = {
  people:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M9 3a4 4 0 1 0 .01 0M16 4a4 4 0 0 1 0 7m2 4q4 1 4 6',
  harvester:'M12 21V10m0 5Q2 16 3 5q9 0 9 10ZM12 12Q11 2 21 3q0 10-9 9Z',
  miner:'M3 21 16 8M8 3q10 0 13 13l-5-5-3-3Z',
  carrier:'M2 6h12v11H8m-5 0H2V6m12 4h4l4 4v3h-2m-4 0h-2M6 15a2.5 2.5 0 1 0 .01 0M18 15a2.5 2.5 0 1 0 .01 0',
  builder:'m3 17 10-10 4 4L7 21ZM9 5l3-3 8 8-3 3M18 8l2-2 2 2-2 2',
  upgrader:'m4 12 8-8 8 8m-16 7 8-8 8 8',
  box:'m12 2 10 5v10l-10 5-10-5V7Zm0 20V12l10-5M2 7l10 5m-5-7.5 10 5',
  split:'M12 21v-6L4 7V3m0 0v6m0-6h6m2 12 8-8V3m0 0h-6m6 0v6',
  undo:'M3 4v6h6m-6 0a9 9 0 1 1 2 8',share:'M8 10l7-4M8 15l7 4M5 9a3 3 0 1 1-.01 0M18 2a3 3 0 1 1-.01 0M18 16a3 3 0 1 1-.01 0',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2Zm6-2v16m6-14v16',
  chart:'M3 3v17h18M6 15l5-6 4 3 6-8',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  list:'M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12',info:'M12 2a10 10 0 1 0 .01 0M12 11v6m0-10v.3',
  git:'M8 21v-4c-4 1-4-2-6-2m14 6v-4q0-1-1-2c7-1 7-8 4-10V2l-4 2a10 10 0 0 0-6 0L5 2v3c-3 2-3 9 4 10q-1 1-1 2',
  play:'M6 4v16l13-8Z',pause:'M7 5h3v14H7Zm7 0h3v14h-3Z',end:'M5 5v14l10-7Zm14-1v16',
  move:'M2 7h9m-7 5h5m-7 5h9m2-14 9 9-9 9m-2-9h10',
  energy:'M13 2 4 14h7l-1 8 10-13h-8Z',loss:'M3 5l8 8 4-4 6 10m-6 0h6v-6',
  target:'M12 3a9 9 0 1 0 .01 0M12 8a4 4 0 1 0 .01 0'
}
function icon(key){
  return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[key]+'" '+(['play','pause'].includes(key)?'fill="currentColor"':'')+'/></svg>'
}
document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon))
const roles = {
  harvester:['採集工','#78d6a4',2,1,1,1],
  miner:['礦工','#ffbc5d',5,2,0,1],
  carrier:['搬運工','#73c1ff',3,0,2,2],
  builder:['建築工','#ef905e',2,1,1,1],
  upgrader:['升級工','#c29aff',3,1,1,1]
}
const keys=Object.keys(roles)
const parts=['WORK','CARRY','MOVE','ATTACK','RANGED_ATTACK','TOUGH','HEAL','CLAIM']
const prices=[100,50,50,80,150,10,250,600]
const capacity={1:300,2:550,3:800,8:12300}
const indicators=[
  ['harvested','採礦總量','miner','#ffc161'],['delivered','運回能源','box','#68baff'],
  ['upgrades','升級點數','upgrader','#be9cff'],['loss','能源損耗','loss','#ef905e']
]
const sum = arr=>arr.reduce((a,b)=>a+b,0)
const cost = role=>sum(role.body.map((n,i)=>n*prices[i]))
const defaults = ()=>({level:1,ticks:5000,near:2,roles:Object.fromEntries(keys.map(k=>[k,{count:roles[k][2],body:roles[k].slice(3).concat(0,0,0,0,0)}]))})
const encode = c=>[1,c.level,c.ticks,c.near,...keys.flatMap(k=>[c.roles[k].count,...c.roles[k].body])].join('.')
function shared(){
  if(!location.hash.startsWith('#s='))return
  const raw=location.hash.slice(3)
  if(!/^[0-9.]{1,180}$/.test(raw))return
  const a=raw.split('.').map(Number)
  if(a.length!==49||a.shift()!==1)return
  const level=a.shift(),ticks=a.shift(),near=a.shift()
  if(!capacity[level]||!Array.from($('ticks').options).some(o=>+o.value===ticks))return
  const cfg={level,ticks,near,roles:{}}
  for(const k of keys){
    const count=a.shift(),body=a.splice(0,8)
    if(count>16||sum(body)>50)return
    cfg.roles[k]={count,body}
  }
  if(near>8||near>cfg.roles.miner.count||cfg.roles.miner.count-near>8)return
  return cfg
}
let cfg=shared()||defaults(),selected='miner',result,previous,worker,index=0,playing=false,anim
function step(id,label,max){
  return '<div class="step"><button data-step="-1" aria-label="減少'+label+'">−</button><input id="'+id+'" type="number" inputmode="numeric" min="0" max="'+max+'" aria-label="'+label+'"><button data-step="1" aria-label="增加'+label+'">+</button></div>'
}
$('roles').innerHTML=keys.map(k=>'<div class="slot" style="--tone:'+roles[k][1]+'"><button class="role" id="role-'+k+'"><i>'+icon(k)+'</i><span>'+roles[k][0]+'</span><span class="price" id="price-'+k+'"></span></button>'+step('count-'+k,roles[k][0]+'目標人數',16)+'</div>').join('')
parts.forEach((p,i)=>{
  const key=['miner','box','move'][i]||'target'
  $(i<3?'parts':'extras').insertAdjacentHTML('beforeend','<div class="part line" style="--tone:'+(['#ffc161','#68baff','#78d6a4'][i]||'#be9cff')+'"><label for="part-'+i+'"><i>'+icon(key)+'</i>'+p+' <small>'+prices[i]+'</small></label>'+step('part-'+i,p,50)+'</div>')
})
$('metrics').innerHTML=indicators.map(([k,label,ic,color])=>'<div class="kpi" style="--tone:'+color+'"><div class="bar"><i>'+icon(ic)+'</i>'+label+'</div><strong id="'+k+'">—</strong><small id="detail-'+k+'"></small></div>').join('')
function setStep(id,n){
  const input=$(id)
  if(document.activeElement!==input||input.value!=='')input.value=n
  input.previousElementSibling.disabled=n<=0
  input.nextElementSibling.disabled=n>=+input.max
}
function status(state,text){
  $('status').dataset.state=state
  $('status').textContent=text
}
function setRange(el){
  const span=el.max-el.min
  el.style.setProperty('--fill',(span?(el.value-el.min)/span:0.5)*100+'%')
}
function refresh(){
  const warnings=[],errors=[]
  if($('applied').dataset.key!==encode(cfg))$('applied').hidden=true
  const miners=cfg.roles.miner.count
  const min=Math.max(0,miners-8),max=Math.min(8,miners)
  cfg.near=Math.min(max,Math.max(min,cfg.near))
  const near=cfg.near,far=miners-near
  $('level').value=cfg.level
  $('ticks').value=cfg.ticks
  $('population').textContent='目標 '+sum(keys.map(k=>cfg.roles[k].count))+' 隻'
  for(const k of keys){
    const role=cfg.roles[k],name=roles[k][0],body=role.body
    const btn=$('role-'+k)
    btn.setAttribute('aria-pressed',k===selected)
    btn.parentElement.classList.toggle('active',k===selected)
    $('price-'+k).textContent=num(cost(role))
    setStep('count-'+k,role.count)
    if(sum(body)>50)errors.push(name+'超過 50 個部件。')
    if(!role.count)continue
    const missing=parts.slice(0,3).filter((_,i)=>!body[i]&&!(i===0&&k==='carrier')&&!(i===1&&k==='miner'))
    if(missing.length)errors.push(name+'需要 '+missing.join('、')+'。')
    if(cost(role)>12300)errors.push(name+'成本超出單基地上限 12,300。')
    else if(cost(role)>capacity[cfg.level])warnings.push(name+'需 '+num(cost(role))+' 能源，開局容量不足，會等擴充。')
  }
  const r=cfg.roles[selected], [w,c,m]=r.body
  const size=sum(r.body)
  $('selected').textContent=roles[selected][0]
  $('selected').style.color=roles[selected][1]
  r.body.forEach((n,i)=>setStep('part-'+i,n))
  $('blocks').innerHTML=r.body.map((n,i)=>('<span style="--tone:'+(['#ffc161','#68baff','#78d6a4'][i]||'#be9cff')+'" title="'+parts[i]+'"></span>').repeat(n)).join('')
  $('size').textContent=size+' / 50'
  $('cost').textContent='◆ '+num(cost(r))+' 能源'
  $('spawnTime').textContent='孵化 '+size*3+' tick'
  const rate={miner:'採礦 '+2*w+'/tick',harvester:'採礦 '+2*w+'/tick',builder:'建造 '+5*w+'/tick',upgrader:'升級 '+w+'/tick',carrier:'滿載 '+(m?Math.max(1,Math.ceil((size-m)/m)):'—')+' tick/格'}
  $('ability').textContent=rate[selected]+'　容量 '+50*c+'　壽命 '+(r.body[7]?600:1500)
  $('splitTotal').textContent='共 '+miners+' 隻'
  $('nearLabel').textContent=near+' 隻'
  $('farLabel').textContent=far+' 隻'
  const slider=$('near')
  slider.max=max;slider.min=min;slider.value=near;slider.disabled=min===max
  slider.setAttribute('aria-valuetext','近礦 '+near+'，遠礦 '+far)
  setRange(slider)
  const pct=miners?Math.round(near/miners*100):0
  $('allocation').innerHTML='<span>'+pct+'% · 距離 8 格</span><span>距離 10 格 · '+(miners?100-pct:0)+'%</span>'
  const choices=[...new Set([max,Math.floor(miners/2),Math.ceil(miners/2),min])]
  $('presets').innerHTML=choices.map(n=>'<button data-near="'+n+'" aria-pressed="'+(n===near)+'">'+n+' / '+(miners-n)+'</button>').join('')
  if(!miners&&!cfg.roles.harvester.count)warnings.push('沒有採礦或採集單位，基地只會被動回能。')
  if(miners&&!cfg.roles.carrier.count)warnings.push('未配置搬運工，遠礦的能源將留在原地。')
  if(cfg.level===1&&!cfg.roles.upgrader.count)warnings.push('沒有升級工，基地會停留在 RCL 1。')
  $('alerts').hidden=!warnings.length&&!errors.length
  $('alerts').className=errors.length?'error':''
  $('alerts').textContent=[...errors,...warnings].join(' ')
  $('run').disabled=!!worker||errors.length>0
  $('share').disabled=errors.length>0
  $('optimize').disabled=$('run').disabled
  if(worker)return
  const changed=!result||encode(result.config)!==encode(cfg)
  if(errors.length)status('error','請修正配置')
  else if(changed)status('dirty',result?'配置已修改 · 顯示上次結果':'尚未執行')
  else status('ready',playing?'播放中':index===result.frames.length-1?'模擬完成':'回放已暫停')
}
function changeInput(input){
  if(input.value==='')return
  const value=Math.min(+input.max,Math.max(0,Math.floor(Number(input.value)||0)))
  input.value=value
  const [type,id]=input.id.split('-')
  if(type==='count'){
    const r=cfg.roles[id]
    if(id==='miner')cfg.near=r.count?Math.round(cfg.near*value/r.count):Math.floor(value/2)
    r.count=value
  }else cfg.roles[selected].body[id]=value
  refresh()
}
for(const k of keys)$('role-'+k).onclick=()=>{selected=k;refresh()}
document.querySelectorAll('.step input').forEach(input=>{
  input.oninput=()=>changeInput(input)
  input.onblur=()=>{if(input.value===''){input.value='0';changeInput(input)}}
  input.parentElement.querySelectorAll('button').forEach(b=>b.onclick=()=>{
    input.value=Number(input.value)+Number(b.dataset.step);changeInput(input)
  })
})
$('presets').onclick=e=>{if(e.target.dataset.near!==undefined){cfg.near=+e.target.dataset.near;refresh()}}
$('near').oninput=e=>{cfg.near=+e.target.value;refresh()}
for(const key of ['level','ticks'])$(key).onchange=e=>{cfg[key]=+e.target.value;refresh()}
$('model').onclick=$('rules').onclick=()=>$('help').showModal()
$('share').onclick=()=>{
  $('shareLink').value=location.href.split('#')[0]+'#s='+encode(cfg)
  $('copy').textContent='複製連結';$('shareDialog').showModal();$('shareLink').select()
}
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText($('shareLink').value);$('copy').textContent='已複製'}
  catch{$('shareLink').select();$('copy').textContent='請手動複製選取的連結'}
}


function render(){
  if(!result)return
  const f=result.frames[index], end=result.totals.tick
  const note={
    harvested:'平均 '+(f.harvested/(f.tick||1)).toFixed(2)+' / tick',
    delivered:'基地 '+num(f.bank)+' / '+num(f.capacity),
    upgrades:'RCL '+f.level+' · 擴充 '+f.extensions+' 座',
    loss:'佔採礦量 '+(100*f.loss/(f.harvested||1)).toFixed(1)+'%'
  }
  for(const [k] of indicators){
    $(k).textContent=num(f[k])
    $('detail-'+k).textContent=note[k]
  }
  $('seek').value=index;setRange($('seek'))
  $('time').textContent='T '+num(f.tick)+' / '+num(end)
  $('legend').innerHTML=keys.map(k=>'<span style="--tone:'+roles[k][1]+'">'+roles[k][0]+' <b>'+f.units.filter(u=>u.role===k).length+'</b></span>').join('')+
    (f.spawnRole?'<small>孵化 '+roles[f.spawnRole][0]+' · '+f.spawnLeft+' tick</small>':'')
  drawColony($('map'),f)
  drawSimChart(result.frames,previous?.frames,index)
}
// Measured samples are annotations only. Neither worker reads these records.
const identity=c=>JSON.stringify([c.level,c.near,...keys.map(k=>{
  const r=c.roles[k]
  return r.count?[r.count,...r.body]:0
})])
function referenceText(c,hit){
  const match=window.references.find(r=>identity(r.config)===identity(c))
  if(!match)return '這組尚無官方引擎實測，僅供估算。'
  let msg='官方 RCL 3 實測 '+num(match.actual)+' tick'
  if(!hit)return msg+'，本次上限內未升到 RCL 3。'
  const diff=hit-match.actual
  return msg+(diff?'，估算'+(diff>0?'晚':'早')+num(Math.abs(diff))+' tick。':'，與估算相同。')
}
$('fixtures').innerHTML=window.references.map(({label,estimate,actual},i)=>
  '<button data-sample="'+i+'"><b>'+label+'</b><span>估 '+num(estimate)+'</span><span>實測 '+num(actual)+'</span><span>載入 ↗</span></button>'
).join('')
$('fixtures').onclick=e=>{
  const btn=e.target.closest('[data-sample]')
  if(!btn)return
  cfg=structuredClone(window.references[+btn.dataset.sample].config)
  $('metric').value='upgrades'
  refresh()
  run(false)
}
if(new URLSearchParams(location.search).has('verify'))$('validation').open=true
function summarize(){
  const t=result.totals,c=result.config
  const hit=result.milestones.find(m=>m.text==='升至 RCL 3')?.tick
  $('accuracy').textContent=(hit?'估計 '+num(hit)+' tick · ':'')+referenceText(c,hit)
  $('runInfo').textContent=num(t.tick)+' tick · 近 '+c.near+' / 遠 '+(c.roles.miner.count-c.near)
  const stats={'近礦總採量':t.sources[0].harvested,'遠礦總採量':t.sources[1].harvested,'生產支出':t.spent,'建造點數':t.build,'基地存量':t.bank,'緩衝區存量':t.buffer,'地面存量':sum(t.sources.map(s=>s.pile)),'被動回能':t.passive}
  $('resultStats').innerHTML=Object.entries(stats).map(([label,n])=>'<div>'+label+'<b>'+num(n)+'</b></div>').join('')
  const over=keys.filter(k=>c.roles[k].count&&cost(c.roles[k])>t.capacity)
  const unavailable=over.length?over.map(k=>roles[k][0]).join('、')+'到結算時仍超過基地容量。':''
  const msg=!t.harvested?'本場沒有採到能源。檢查採集單位的人數、身體成本與開局容量。':
    !t.delivered?'沒有能源運回基地。請檢查搬運與採集能力。':
    '每 100 單位採礦量中，約 '+(100*t.delivered/t.harvested).toFixed(1)+' 單位運回基地。'+
    (t.loss>0.25*t.harvested?'損耗較高，可以測試增加搬運工或提高能源消耗量。':'')
  $('summary').textContent=unavailable+msg
  $('events').innerHTML=result.milestones.map(e=>'<li><b>T '+num(e.tick)+'</b>'+e.text+'</li>').join('')
  $('roster').innerHTML=keys.map(k=>{
    const r=c.roles[k]
    return roles[k][0]+' × '+r.count+'　'+r.body.map((n,i)=>n?parts[i]+' × '+n:'').filter(Boolean).join(' · ')
  }).join('<br>')
}
function playback(active){
  playing=active
  cancelAnimationFrame(anim)
  $('play').innerHTML='<i>'+icon(playing?'pause':'play')+'</i>'
  $('play').setAttribute('aria-label',playing?'暫停':'播放')
  if($('status').dataset.state==='ready')status('ready',playing?'播放中':index===result.frames.length-1?'模擬完成':'回放已暫停')
}
$('play').onclick=()=>{
  if(!result||worker)return
  if(playing)return playback(false)
  if(index===result.frames.length-1)index=0
  playback(true);render()
  let last=performance.now(),fraction=0
  const frame=t=>{
    if(!playing)return
    fraction+=Math.min(t-last,200)*Number($('speed').value)/5000
    last=t
    if(fraction>=1){
      index=Math.min(index+Math.floor(fraction),result.frames.length-1)
      fraction%=1
      render()
    }
    if(index===result.frames.length-1)playback(false)
    else anim=requestAnimationFrame(frame)
  }
  anim=requestAnimationFrame(frame)
}
function seek(i){
  if(!result||worker)return
  index=i;playback(false);render()
}
$('seek').oninput=e=>seek(Number(e.target.value))
$('end').onclick=()=>result&&seek(result.frames.length-1)
$('chart').onclick=e=>result&&seek(chartIndex(e,result.frames))
$('metric').onchange=render
window.addEventListener('resize',render)
function run(scroll,fromOptimizer=false){
  if(!fromOptimizer)$('applied').hidden=true
  playback(false)
  worker?.terminate()
  const config=structuredClone(cfg)
  $('run').disabled=true
  $('optimize').disabled=true
  $('play').disabled=true
  status('running','計算中…')
  function fail(message){
    worker?.terminate();worker=null
    $('play').disabled=!result
    refresh()
    $('alerts').hidden=false
    $('alerts').className='error'
    $('alerts').textContent=message
    status('error','運算失敗')
  }
  try{
    const task=worker=new Worker('sim-worker.js?v=3')
    task.onerror=()=>{if(task===worker)fail('無法載入模擬引擎。請從 GitHub Pages 開啟並重新整理。')}
    task.onmessage=({data})=>{
      if(task!==worker)return
      if(data.error)return fail(data.error)
      task.terminate();worker=null
      previous=result ? {frames:result.frames.map(f=>({...f,units:{length:f.units.length}}))} : null
      result={...data.result,config}
      index=result.frames.length-1
      $('seek').max=index
      $('play').disabled=false
      refresh();summarize();render()
      if(scroll&&matchMedia('(max-width:820px)').matches&&!fromOptimizer)($('alerts').hidden?$('dashboard'):$('alerts')).scrollIntoView({block:'start'})
    }
    task.postMessage(config)
  }catch(err){fail(err.message)}
}
$('run').onclick=()=>run(true)
$('reset').onclick=()=>{
  cfg=defaults();selected='miner'
  $('advanced').open=false
  $('metric').value='harvested'
  $('speed').value='250'
  if(location.hash)history.replaceState(null,'',location.pathname+location.search)
  refresh();run(false)
}
$('csv').onclick=()=>{
  if(!result)return
  const columns=['tick','harvested','delivered','upgrades','build','loss','spent','passive','bank','buffer','capacity','level','progress','extensions']
  const lines=[[...columns,'nearHarvest','farHarvest','nearPile','farPile',...keys].join(',')]
  for(const f of result.frames)lines.push([...columns.map(k=>f[k]),...f.sources.map(s=>s.harvested),...f.sources.map(s=>s.pile),...keys.map(k=>f.units.filter(u=>u.role===k).length)].join(','))
  const a=document.createElement('a')
  a.download='screeps-'+result.config.ticks+'-'+result.config.near+'-'+(result.config.roles.miner.count-result.config.near)+'.csv'
  a.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv'}))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
refresh()
if(!$('run').disabled)run(false)
