'use strict'
// The blind sample contains only V14 races. Four older worlds also carry
// a V13range reference, synchronized by tick, never counted in the sample.
const $ = id => document.getElementById(id)
const fmt = n => Number.isFinite(n) ? n.toLocaleString('en-US') : '—'
const percent = (n,d) => Number.isFinite(n) && d>0 ? (100*n/d).toFixed(1).replace(/\.0$/,'')+'%' : '—'
const sides = ['西北','東南'], sideClass = ['west','east']
const css = key => getComputedStyle(document.documentElement).getPropertyValue('--'+key).trim()
const colors = sideClass.map(css), road = css('road')
const cutoff=30000, sampleSize=10, goal=18
const title = k => linesMode ? (k==='v13range'?'原調度':'依積貨選礦') : k==='v13range' ? 'V13 依路程換代' : 'V14'
const sign = n => (n>0?'+':'')+fmt(n)
const summary = e => e?.summary?.data || e?.summary || []
const record = (n,e) => Number.isSafeInteger(n) && n>0 && n<=e.end
const pass = (n,e) => record(n,e) && n<cutoff
const passed = e => sides.filter((_,i)=>pass(summary(e)[i]?.rcl5,e)).length
const missing = e => e.status==='limit'?'逾時':e.status==='stopped'?'中止':'未達'
const finish = (r,i) => summary(r.info)[i]?.rcl5 ?? r.players[i].milestones?.rcl5
const versions = group => !group.v14.blind && group.v13range?.path?['v13range','v14']:['v14']
const linkTo = (seed,t) => '#'+[seed,...(linesMode?['lines']:versions(manifest[seed])),...(t?[Math.floor(t)]:[])].join('/')
const steps = g => g.v14.controllerSteps ?? summary(g.v14)[0]?.controllerSteps
const route = g => !Number.isFinite(steps(g))?'unknown':steps(g)>25?'long':'short'
let manifest={},blind=[],training=[],races=[],times=[],views=[]
let currentSeed,routeFilter='all',serial=0,cursor=1,raf=0,stamp=0,playing=false,loading
const group = () => manifest[currentSeed]
const isBlind = () => group()?.v14.blind
const currentList = () => isBlind()?blind:training
const selectedView = () => views[+$('view').value] || {room:-1}
const lastTick = () => times.at(-1)
const nearestFrame = (r,t) => r.frames.findLast(f=>f.tick<=t)
const lastChoices = {blind:'',training:''}

function initBoard() {
  const entries=Object.entries(manifest).filter(([seed,g])=>/^\d+$/.test(seed)&&g.v14?.path)
  blind=entries.filter(([,g])=>g.v14.blind===true).sort(([,a],[,b])=>a.v14.blindIndex-b.v14.blindIndex)
  training=entries.filter(([,g])=>g.v14.blind===false).sort(([,a],[,b])=>a.v14.blindIndex-b.v14.blindIndex)
  const total=blind.reduce((n,[,g])=>n+passed(g.v14),0)
  const both=blind.filter(([,g])=>passed(g.v14)===2).length
  const completed=blind.length===sampleSize
  $('successRate').textContent=completed?percent(total,2*sampleSize):'待結算'
  $('successCount').innerHTML=total+' <small>/ '+(blind.length*2)+'</small>'
  $('bothCount').innerHTML=both+' <small>/ '+blind.length+' 圖</small>'
  $('meter').replaceChildren(...Array.from({length:sampleSize*2},(_,i)=>{
    const segment=document.createElement('i')
    segment.classList.toggle('won',i<total)
    return segment
  }))
  const msg=completed?(total>=goal?'達成 90% 目標':'距 90% 差 '+(goal-total)+' 個起點'):'已載入 '+blind.length+' / 10 圖'
  $('successRate').after(Object.assign(document.createElement('small'),{textContent:msg}))
  $('successRate').className=completed&&total>=goal?'west':''
  $('blindMode').disabled=!blind.length
  $('trainingMode').disabled=!training.length
  if(!blind.length&&!training.length)throw Error('還沒有已完成的場次')
}
function seedOptions() {
  $('seed').replaceChildren()
  for(const [label,list] of [['新圖盲測',blind],['舊圖對照',training]]){
    if(!list.length||list!==currentList())continue
    const opt=document.createElement('optgroup')
    opt.label=linesMode?'礦線分配對照':label
    opt.append(...list.map(([seed])=>new Option('地圖 '+seed,seed)))
    $('seed').append(opt)
  }
  if(!$('seed').length)throw Error('還沒有已完成的場次')
}
function drawBoard() {
  const sample=isBlind(),list=currentList()
  const metric=$('blindMetric').value
  const compare=!sample&&list.some(([,g])=>g.v13range)
  $('standings').hidden=false
  $('boardTitle').textContent=linesMode?'礦線分配對照':sample?'新圖盲測':'舊圖對照'
  $('boardSummary').textContent=sample?
    '地圖按抽籤順序排列。點成績會跳到該時刻。':
    linesMode?'點成績可比較同一時刻的兩局。':'四張調整用地圖不計入盲測。左列為 V13 依路程換代版。'
  $('routes').hidden=!sample
  for(const b of $('routes').children) {
    const key=b.dataset.kind
    const maps=list.filter(([,g])=>key==='all'||route(g)===key)
    const n=maps.reduce((sum,[,g])=>sum+passed(g.v14),0)
    const label={all:'全部',short:'≤ 25 步',long:'> 25 步'}[key]
    b.setAttribute('aria-pressed',String(routeFilter===key))
    b.disabled=!maps.length
    b.replaceChildren(label,Object.assign(document.createElement('span'),{textContent:n+'/'+(maps.length*2)}))
    b.title='RCL 5 達標起點 '+n+' / '+(maps.length*2)
  }
  const headers=sides.map((s,i)=>'<th scope="col" class="'+sideClass[i]+'">'+s+'</th>').join('')
  $('boardHead').innerHTML=compare?
    '<tr><th scope="col" rowspan="2">地圖</th><th scope="colgroup" colspan="2">'+(linesMode?'原調度':'V13')+'</th><th scope="colgroup" colspan="2">'+(linesMode?'依積貨選礦':'V14')+'</th></tr><tr>'+headers+headers+'</tr>':
    '<tr><th scope="col">地圖</th>'+headers+'</tr>'
  $('blindRows').replaceChildren()
  for(const [seed,g] of list) {
    const row=$('blindRows').insertRow()
    row.dataset.seed=seed
    row.hidden=sample&&routeFilter!=='all'&&route(g)!==routeFilter
    row.classList.toggle('selected',seed===currentSeed)
    const th=document.createElement('th')
    th.scope='row'
    const name=document.createElement('a')
    name.href=linkTo(seed)
    name.title='回放地圖 '+seed
    name.append(seed,Object.assign(document.createElement('span'),{textContent:fmt(steps(g))+' 步'}))
    if(seed===currentSeed)name.setAttribute('aria-current','true')
    th.append(name)
    row.append(th)
    for(const version of (compare?['v13range','v14']:['v14']))for(const [i,side] of sides.entries()){
      const cell=row.insertCell()
      const entry=g[version]
      if(!entry){cell.textContent='—';continue}
      const n=summary(entry)[i]?.[metric],a=document.createElement('a')
      let tick=entry.end
      if(metric==='up30') {
        if(entry.end>=cutoff && Number.isFinite(n)){tick=cutoff;a.textContent=fmt(n)}
        else {a.textContent=entry.end<cutoff?'先結束':'無紀錄';a.className='miss'}
      } else if(record(n,entry)) {
        tick=n
        a.textContent=fmt(n)
        if(metric==='rcl5')a.className=pass(n,entry)?'pass':'late'
      } else {
        a.className='miss'
        a.textContent=missing(entry)
      }
      a.href=linkTo(seed,tick)
      a.title=seed+' '+title(version)+' '+side+' '+$('blindMetric').selectedOptions[0].textContent+' '+a.textContent+' · 跳到 T'+fmt(tick)
      a.setAttribute('aria-label',a.title)
      cell.append(a)
    }
  }
  $('blindKey').textContent=(metric==='up30'?'兩家提早完賽時沒有 T30,000 快照。':
    metric==='rcl5'?'✓ 早於 T30,000。底線表示到達較晚。':'數字是首次達到該等級的 tick。')+
    ' 步數是基地到控制器升級範圍的規劃距離。'
}
function goSeed(seed,t=null,scroll=false) {
  if(!manifest[seed]?.v14)return
  const hash=linkTo(seed,t)
  if(hash!==location.hash)history.pushState(null,'',hash)
  openRace(seed,t)
  if(scroll)$('viewer').scrollIntoView({block:'start'})
}
function showHash() {
  const [raw,...rest]=location.hash.slice(1).split('/')
  const seed=[...blind,...training].some(([s])=>s===raw)?raw:(blind[0]||training[0])[0]
  const jump=/^\d{1,6}$/.test(rest.at(-1))&& +rest.at(-1)>0 ? +rest.at(-1) : null
  openRace(seed,jump)
}
async function unpack(entry,key,signal) {
  const res=await fetch(entry.path,{signal})
  if(!res.ok)throw Error(entry.path+' HTTP '+res.status)
  if(typeof DecompressionStream==='undefined')throw Error('瀏覽器缺少 gzip 解壓縮功能')
  const data=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).json()
  if(data.frames?.at(-1)?.tick!==data.end || data.end!==entry.end || data.rooms?.length!==9)
    throw Error('回放紀錄不完整')
  data.info=entry
  data.key=key
  data.samples=Array.isArray(data.samples)?data.samples:[]
  data.sites=(data.sites||[]).filter(Boolean)
  return data
}
async function openRace(seed,t) {
  pause()
  const reload=seed!==currentSeed || !races.length
  currentSeed=seed
  const sample=isBlind()
  lastChoices[sample?'blind':'training']=seed
  seedOptions()
  $('seed').value=seed
  if(linesMode)describeLines()
  $('blindMode').setAttribute('aria-pressed',String(sample))
  $('trainingMode').setAttribute('aria-pressed',String(!sample))
  const keys=versions(group())
  $('viewer').classList.toggle('compare',keys.length===2)
  if(!sample || (routeFilter!=='all'&&route(group())!==routeFilter))routeFilter='all'
  drawBoard()
  if(!reload){seek(t??Math.min(15000,lastTick()));return}
  const id=++serial
  loading?.abort()
  loading=new AbortController()
  const signal=loading.signal
  races=[]
  $('controls').inert=true
  $('view').disabled=true
  $('note').textContent='載入 '+seed+' 回放…'
  for(const key of ['legend','delta','report','trends','telemetry'])$(key).hidden=true
  for(const key of ['maps','charts','jumps'])$(key).replaceChildren()
  try {
    const data=await Promise.all(keys.map(key=>unpack(group()[key],key,signal)))
    if(id!==serial)return
    races=data
    times=[...new Set(races.flatMap(r=>r.frames.map(f=>f.tick)))].sort((a,b)=>a-b)
    $('slider').max=lastTick()
    buildViews()
    for(const r of races)addPanel(r)
    eventButtons()
    outcome()
    updateSeries()
    $('controls').inert=false
    $('view').disabled=false
    $('note').textContent=''
    $('legend').hidden=$('report').hidden=$('trends').hidden=false
    seek(t??Math.min(15000,lastTick()))
  } catch(e) {
    if(id!==serial)return
    races=[]
    $('maps').replaceChildren()
    $('controls').inert=true
    for(const key of ['legend','delta','report','trends','telemetry'])$(key).hidden=true
    $('note').textContent='無法載入 '+seed+' 回放。'+e.message+' '
    const retry=document.createElement('button')
    retry.textContent='重試'
    retry.onclick=()=>openRace(seed,t)
    $('note').append(retry)
  }
}

function eventButtons() {
  const jumps=$('jumps'),events=$('event')
  const buttons=[['開局',1],['T5,500',5500],['T15,000',15000],['T25,000',25000],['T30,000',cutoff]]
  const first=Math.min(...races.flatMap(r=>sides.map((_,i)=>finish(r,i)||Infinity)))
  const keys={scout:'偵察',firstHarvest:'首次外採',firstReturn:'首次回運',firstRoad:'首條道路',rcl2:'RCL 2',rcl3:'RCL 3',reserved:'首次 Reserve',rcl4:'RCL 4',rcl5:'RCL 5'}
  events.replaceChildren(new Option('更多事件',''))
  for(const r of races)for(const [i,p] of r.players.entries()) {
    const opt=document.createElement('optgroup')
    opt.label=title(r.key)+' · '+sides[i]
    const marks=Object.entries(p.milestones||{}).filter(([k,v])=>keys[k]&&record(v,r))
      .map(([k,t])=>[keys[k],t])
    for(const e of p.downgrades||[])marks.push(['降至 RCL '+e.level,e.tick])
    const transfer=r.samples.find(s=>s.logistics?.[i]?.relays>0)
    if(transfer)marks.push(['首筆接力快照',transfer.tick])
    for(const [label,t] of marks.sort((a,b)=>a[1]-b[1]))opt.append(new Option(label+' · T'+fmt(t),t))
    events.append(opt)
  }
  buttons.push(['首次 RCL 5',first],['結算',lastTick()])
  for(const [label,t] of buttons){
    if(t>lastTick())continue
    const b=document.createElement('button')
    b.textContent=label;b.dataset.tick=t;b.onclick=()=>jumpTo(t)
    jumps.append(b)
  }
}
function buildViews() {
  const r=races[0]
  views=[{room:-1,label:'九房全圖'}]
  r.rooms.forEach((label,room)=>{
    const i=r.players.findIndex(p=>p.room===room)
    const targets=r.players.flatMap((p,i)=>p.target===room?[sides[i]]:[])
    const role=i>=0?sides[i]+'主房':targets.length?targets.join('、')+'外礦':''
    views.push({room,label:label+(role?' · '+role:'')})
  })
  for(const [i,p] of r.players.entries()) {
    const [x,y]=r.controllers[p.room]
    views.push({room:p.room,kind:'controller',side:i,x,y,label:sides[i]+'升級區'})
  }
  const rooms=[...new Set(r.players.flatMap(p=>[p.room,p.target]))]
  for(const room of rooms)r.coords[room].forEach(([x,y],idx)=>{
    views.push({room,x,y,kind:'mine',idx,label:r.rooms[room]+' 礦點 '+(idx+1)})
  })
  $('view').replaceChildren(...views.map((v,i)=>new Option(v.label,i)))
}
function addPanel(r) {
  const panel=$('panel').content.firstElementChild.cloneNode(true)
  panel.querySelector('h2').textContent=title(r.key)+' · '+currentSeed
  r.el=panel
  r.map=panel.querySelector('.map')
  r.map.setAttribute('aria-label',title(r.key)+' 物流地圖，選擇上方地圖視角可放大房間')
  r.map.onclick=e=>{
    const rect=r.map.getBoundingClientRect()
    const col=Math.floor((e.clientX-rect.left)/rect.width*3)
    const row=Math.floor((e.clientY-rect.top)/rect.height*3)
    $('view').value=selectedView().room<0?Math.min(9,1+row*3+col):0
    render()
  }
  r.map.onmousemove=e=>{
    if(selectedView().room>=0)return
    const cell=Math.floor(e.offsetX*3/r.map.clientWidth)+3*Math.floor(e.offsetY*3/r.map.clientHeight)
    r.map.title='放大 '+r.rooms[cell]
  }
  $('maps').append(panel)
  r.bg=background(r)
  r.samplesByTick=new Map(r.samples.map(s=>[s.tick,s.logistics]))
  const samples=r.frames.filter(f=>f.tick%500===0)
  r.series={}
  for(const key of ['upgrades','spent','returned','home','relayEnergy','dry','pile','pool','carried','total']){
    r.series[key]=samples.map((f,i)=>f.scores.map((s,j)=>{
      const inc=k=>s[k]-(samples[i-1]?.scores[j][k]||0)
      if(key==='pile')return localStock(r,f,j)
      if(key==='pool')return s.bank+s.stored
      if(key==='carried')return s.carried
      if(key==='total')return s.harvested
      if(key==='home')return inc('harvested')-inc('remoteHarvest')
      if(key==='relayEnergy'||key==='dry'){
        const now=r.samplesByTick.get(f.tick)?.[j]
        const prev=r.samplesByTick.get(f.tick-500)?.[j]
        if(!now||(i&&!prev))return null
        if(key==='relayEnergy')return now.relayEnergy-(prev?.relayEnergy||0)
        const station=(now.starvation?.stationTicks||0)-(prev?.starvation?.stationTicks||0)
        return station?100*((now.starvation?.dryTicks||0)-(prev?.starvation?.dryTicks||0))/station:null
      }
      return inc(key)
    }))
  }
  const chart=document.createElement('div')
  chart.innerHTML='<div class="spread"><b></b><span></span></div><canvas class="spark" width="960" height="124"></canvas>'
  chart.querySelector('b').textContent=title(r.key)
  r.spark=chart.querySelector('canvas')
  r.spark.setAttribute('aria-label',title(r.key)+' 西北與東南趨勢')
  r.spark.onclick=e=>jumpTo(e.offsetX/r.spark.clientWidth*lastTick())
  $('charts').append(chart)
}
function updateSeries() {
  const key=$('metric').value
  for(const r of races)r.points=r.series[key]
  const high=key==='dry'?100:Math.max(1,...races.flatMap(r=>r.points.flat().filter(Number.isFinite)))
  for(const r of races) {
    r.maxY=high
    r.spark.parentElement.querySelector('span').textContent=r.points.flat().some(Number.isFinite)?
      '0 – '+fmt(high)+(key==='dry'?'%':''):'這場沒有此項紀錄'
    paintChart(r)
  }
}
function paintChart(r) {
  const g=r.spark.getContext('2d'),X=t=>t/lastTick()*958
  g.clearRect(0,0,960,124)
  g.strokeStyle='#263e50';g.lineWidth=1
  for(const y of [7,62,117]){g.beginPath();g.moveTo(0,y);g.lineTo(960,y);g.stroke()}
  for(let i=0;i<2;i++){
    g.beginPath();g.strokeStyle=colors[i];g.lineWidth=3
    let ready=false
    r.points.forEach((p,k)=>{
      if(!Number.isFinite(p[i])){ready=false;return}
      const y=117-p[i]*110/r.maxY
      if(ready)g.lineTo(X(k*500),y)
      else g.moveTo(X(k*500),y)
      g.lineTo(X((k+1)*500),y);ready=true
    })
    g.stroke()
  }
  if(lastTick()>=cutoff){g.fillStyle=road;g.fillRect(X(cutoff),0,2,124)}
  g.fillStyle='white';g.fillRect(X(cursor),0,3,124)
}
function outcome() {
  const r=races.at(-1)
  $('delta').hidden=races.length!==2
  if(races.length===2){
    $('delta').innerHTML=sides.map((side,i)=>{
      const a=finish(races[0],i),b=finish(r,i)
      const change=a&&b?(a===b?'同時達到':(a>b?'提早 ':'晚 ')+fmt(Math.abs(a-b))+' tick'):b?'只有 '+title(r.key)+' 達到':a?'只有 '+title(races[0].key)+' 達到':'兩版均未達'
      return '<div class="'+sideClass[i]+'"><b>'+side+' RCL 5</b><span>'+(a?fmt(a):'—')+' → '+(b?fmt(b):'—')+'</span><strong>'+change+'</strong></div>'
    }).join('')
  }
  $('reportStamp').textContent=currentSeed+' · T'+fmt(r.end)
  const reports=sides.map((_,i)=>{
    const s=summary(r.info)[i]||{},log=r.logistics?.[i]||{},roi=log.roi||{}
    const {dryTicks,stationTicks,priorityTrips,drops}={...log.starvation,...s}
    const returned=s.roiReturned??roi.returned,fleet=s.roiFleet??roi.fleet,claims=s.roiClaims??roi.claims
    return {
      '升級工缺能率':percent(dryTicks,stationTicks),
      '缺能人次 / 在站人次':fmt(dryTicks)+' / '+fmt(stationTicks),
      '優先配送決策':fmt(priorityTrips),
      '整車卸貨次數':fmt(drops),
      '接力次數':fmt(s.relays??log.relays),
      '接力能量':fmt(s.relayEnergy??log.relayEnergy),
      '外運卸貨量':fmt(returned),
      '外勤採運成本':fmt(fleet),
      '預約工成本':fmt(claims),
      '跨房淨收益':sign(s.roiNet??(returned-fleet-claims)),
    }
  })
  $('ledger').innerHTML=[Object.keys(reports[0]).slice(0,5),Object.keys(reports[0]).slice(5)].map((keys,j)=>
    '<table><thead><tr><th scope="col">'+(j?'外勤與接力':'配送與斷糧')+'</th><th class="west" scope="col">西北</th><th class="east" scope="col">東南</th></tr></thead><tbody>'+
    keys.map(k=>'<tr><th scope="row">'+k+'</th>'+reports.map(row=>'<td>'+row[k]+'</td>').join('')+'</tr>').join('')+
    '</tbody></table>').join('')
}

function background(r) {
  const bg=document.createElement('canvas')
  bg.width=bg.height=900
  const g=bg.getContext('2d')
  // One shared 6 px terrain cell at all zoom levels.
  r.terrain.forEach((terrain,j)=>{
    const X=j%3*300,Y=Math.floor(j/3)*300
    const wall=i=>Boolean(+terrain[i]&1)
    for(let i=0;i<2500;i++){
      const x=X+i%50*6,y=Y+Math.floor(i/50)*6
      g.fillStyle=wall(i)?'#070f17':(+terrain[i]&2)?'#233b32':'#192b37'
      g.fillRect(x,y,6,6)
      if(wall(i)&&!wall(i-50)){g.fillStyle='#020913';g.fillRect(x,y,6,1)}
      if(!wall(i)&&wall(i-50)){g.fillStyle='#233745';g.fillRect(x,y,6,1)}
    }
  })
  return bg
}
function draw(r,f) {
  const c=r.map,g=c.getContext('2d'),{room:z,x:cx,y:cy,kind,idx,side}=selectedView()
  const layer=$('layer').value
  const edge=kind?15:z>=0?50:150,scale=900/edge,tile=n=>(n+.5)*scale
  const start=n=>kind?Math.max(0,Math.min(50-edge,n-7)):0
  const ox=(z<0?0:z%3*50)+start(cx),oy=(z<0?0:Math.floor(z/3)*50)+start(cy)
  g.imageSmoothingEnabled=false
  g.drawImage(r.bg,ox*6,oy*6,edge*6,edge*6,0,0,900,900)
  c.style.cursor=z<0?'zoom-in':'zoom-out'
  if(z>=0){
    c.title='返回九房全圖'
    g.fillStyle='#8fcdea0d'
    for(let a=0;a<900;a+=scale){g.fillRect(a,0,1,900);g.fillRect(0,a,900,1)}
  }
  const densityFrames=layer==='heat'?r.frames.filter(k=>!(k.tick%50)&&k.tick>f.tick-500&&k.tick<=f.tick):[]
  function label(s,x,y,color,size=20) {
    g.font='bold '+size+'px monospace';g.textAlign='center'
    const w=g.measureText(s).width+14
    g.fillStyle='#06121aec';g.fillRect(x-w/2,y-size,w,size+7)
    g.fillStyle=color;g.fillText(s,x,y)
  }
  function circle(x,y,rad,col,empty) {
    g.beginPath();g.arc(tile(x),tile(y),rad,0,Math.PI*2)
    g.fillStyle=empty?'#0d1924':col;g.fill()
    g.strokeStyle=empty?col:'#07151e';g.lineWidth=empty?2.4:1;g.stroke()
  }
  function diamond(x,y,col,size,fill) {
    g.save();g.translate(tile(x),tile(y));g.rotate(Math.PI/4);g.lineWidth=2.5
    g.strokeStyle=g.fillStyle=col;g[fill?'fillRect':'strokeRect'](-size,-size,2*size,2*size);g.restore()
  }
  if(z<0){
    for(const [i,p] of r.players.entries()){
      g.fillStyle=colors[i]+'0a'
      g.fillRect(p.room%3*300,Math.floor(p.room/3)*300,300,300)
    }
  }
  // No future station or end-of-race telemetry is projected onto a past frame.
  const snapshot=r.samples.findLast(sample=>sample.tick<=f.tick)
  let stationCount=0
  f.rooms.forEach((room,j)=>{
    if(z>=0&&j!==z)return
    g.save()
    g.translate((j%3*50-ox)*scale,(Math.floor(j/3)*50-oy)*scale)
    g.beginPath();g.rect(0,0,scale*50,scale*50);g.clip()
    for(const [x,y,type,i,n] of room.structures) {
      if(type==='road'){g.fillStyle=road;g.fillRect(x*scale,y*scale,scale,scale)}
      else if(z>=0&&type==='extension')circle(x,y,scale*.38,n?'#ffc95f':colors[i],!n)
      else if(z>=0&&type.endsWith('Site')){
        g.strokeStyle='#dae4ef';g.lineWidth=1.6;g.setLineDash([3,3])
        g.strokeRect(x*scale+1,y*scale+1,scale-2,scale-2);g.setLineDash([])
      }
    }
    if(layer!=='heat')for(const [x,y,u,v,i] of room.trails){
      g.strokeStyle=colors[i]+'a4';g.lineWidth=Math.max(2.9,scale*.19);g.lineCap='round'
      g.beginPath();g.moveTo(tile(x),tile(y));g.lineTo(tile(u),tile(v));g.stroke()
    }
    for(const [k,[x,y]] of r.coords[j].entries()){
      g.shadowColor='#efb54a88';g.shadowBlur=scale+3
      diamond(x,y,'#ffd46c',Math.max(5.4,scale*.36),true)
      g.shadowBlur=0
      if(z>=0&&!kind)label(fmt(room.sources[k]),Math.max(46,Math.min(854,tile(x))),tile(y)+(y<4?40:-20),'#ffdb79',22)
    }
    for(const [x,y,n] of room.piles||[]) {
      const d=Math.max(3.5,scale*.26)
      g.strokeStyle='#ffe287';g.lineWidth=2.5
      g.strokeRect(tile(x)-d,tile(y)-d,2*d,2*d)
      if(kind)label('地 '+n,tile(x),tile(y)-scale*.4,'#ffe287',17)
    }
    const [a,b]=r.controllers[j]
    g.strokeStyle=colors[room.holder]||'#c0ccda';g.lineWidth=2.7
    const size=Math.max(5.2,scale*.42)
    g.strokeRect(tile(a)-size,tile(b)-size,2*size,2*size)
    if(z>=0){
      g.strokeStyle='#adbbee66';g.lineWidth=2;g.setLineDash([5,6])
      g.strokeRect((a-3)*scale,(b-3)*scale,7*scale,7*scale);g.setLineDash([])
    }
    for(const [i,p] of r.players.entries())if(p.room===j){
      const radius=Math.max(9,scale*.56)
      circle(...p.spawn,radius,colors[i],true)
      circle(...p.spawn,radius*.52,colors[i],false)
      const h=snapshot?.logistics?.[i]?.station14
      if(h && h.until>f.tick && Number.isFinite(h.x)&&Number.isFinite(h.y)){
        stationCount++
        g.strokeStyle='#c4a2ff';g.lineWidth=3;g.setLineDash([7,4])
        g.strokeRect((h.x-3)*scale,(h.y-3)*scale,scale*7,scale*7)
        g.setLineDash([])
      }
    }
    for(const s of r.sites)if(s.room===j&&s.kind==='gate')diamond(s.x,s.y,'#69c6ff',Math.max(8,scale*.72),false)
    if(layer==='heat'){
      const density=new Map()
      for(const k of densityFrames)for(const [t,x,y] of k.rooms[j].dots)if(t===1||t===4){
        const key=x+50*y;density.set(key,(density.get(key)||0)+1)
      }
      for(const [key,n] of density)circle(key%50,Math.floor(key/50),Math.max(4,scale*.18)+Math.min(8,n),n>4?'#ff6456':n>1?'#ffc456':'#78aedd',false)
    } else for(const [t,x,y,energy,i] of room.dots){
      const miner=t===2||t===5,car=t===1||t===4
      if(!car&&!miner&&layer==='fleet')continue
      const col=colors[i],rad=Math.max(car?5.3:3.9,scale*.39)
      if(kind&&(car||miner||t===3)){
        g.fillStyle=col;g.fillRect(tile(x)-27,tile(y)-27,54,54)
        g.textAlign='center';g.fillStyle='#071620';g.font='bold 20px system-ui'
        g.fillText(miner?'礦':car?'車':'升',tile(x),tile(y)-4);g.font='bold 22px monospace';g.fillText(energy,tile(x),tile(y)+21)
      } else if(miner){
        const w=Math.max(5,rad)
        g.beginPath();g.moveTo(tile(x),tile(y)-w);g.lineTo(tile(x)+w,tile(y)+w);g.lineTo(tile(x)-w,tile(y)+w)
        g.fillStyle=col;g.fill();g.strokeStyle='#071620';g.lineWidth=1;g.stroke()
      } else circle(x,y,rad,col,car&&!energy)
    }
    if(!kind){
      const home=r.players.findIndex(p=>p.room===j)
      const owner=home>=0?home:room.holder
      const suffix=home>=0?' RCL '+f.scores[home].rcl:colors[owner]?' '+(owner?'SE':'NW')+' '+room.reservation:''
      const caption=r.rooms[j]+suffix
      const fs=z<0?19:24
      label(caption,Math.round(fs*.30*caption.length)+12,fs+6,colors[owner]||'#b0c2d3',fs)
    }
    g.restore()
  })
  if(z<0){
    g.fillStyle='#405568'
    for(const a of [299,599]){g.fillRect(a,0,2,900);g.fillRect(0,a,900,2)}
  }
  if(kind)label(kind==='mine'?'礦量 '+fmt(f.rooms[z].sources[idx]):sides[side]+' RCL '+fmt(f.scores[side].rcl),450,40,'#ffdb79',27)
  return stationCount?'接力試用區 · T'+fmt(snapshot.tick)+' 觀測':''
}

function telemetry(r) {
  const frame=r.samples.findLast(s=>s.tick<=cursor)
  if(!frame){$('telemetry').hidden=true;return}
  $('telemetry').hidden=false
  const stamp=frame.tick+'_'+[0,1].map(i=>frame.logistics[i]?.station14?.until>cursor).join('_')
  if(r.sampleStamp===stamp)return
  r.sampleStamp=stamp
  $('sampleTick').textContent='截至 T'+fmt(frame.tick)+(frame.tick===r.end?' · 結束':'')
  const long=steps(group())>25
  $('sampleValues').innerHTML=sides.map((side,i)=>{
    const log=frame.logistics[i]||{}
    const {stationTicks,dryTicks}=log.starvation||{}
    const roi=log.roi||{},fleet=log.fleet14||{}
    const h=log.station14
    const active=h?.until>cursor && Number.isFinite(h.x)&&Number.isFinite(h.y)
    const fields=[0,1,2,3].map(k=>fleet[k]?.goal).map(fmt)
    const rows=[
      ['升級工缺能率',percent(dryTicks,stationTicks)],
      ['跨房淨收益',sign(roi.returned-roi.fleet-roi.claims)],
    ]
    if(long)rows.push(['接力能量',fmt(log.relayEnergy)],['主房 CARRY 目標',fields.slice(0,2).join(' / ')],['外礦 CARRY 目標',fields.slice(2).join(' / ')])
    return '<section><div class="spread"><h3 class="'+sideClass[i]+'">'+side+'</h3>'+
      (active?'<button data-room="'+r.players[i].room+'">查看接力區 ('+fmt(h.x)+', '+fmt(h.y)+')</button>':'')+
      '</div><dl>'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl></section>'
  }).join('')
  $('sampleHelp').textContent=long?'每條礦線的 CARRY 目標以部件數表示，依礦點順序列出兩條線。紫色虛線框標示最近快照中尚在試用期的接力區。':'主房到升級區在 25 步內，這場未啟用擴編與路上接力。'
}
$('sampleValues').onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  $('view').value=Number(b.dataset.room)+1
  $('layer').value='all'
  pause()
  render()
  $('viewer').scrollIntoView({block:'start'})
}
function render() {
  if(!races.length)return
  $('slider').value=cursor
  $('clock').textContent='T '+fmt(Math.floor(cursor))+' / '+fmt(lastTick())
  telemetry(races.at(-1))
  const detail=selectedView().kind
  $('hint').textContent=$('layer').value==='heat'?'近期 500 tick 快照車流 · 藍 1　黃 2–4　紅 5 以上':
    detail?'礦、車、升分別代表礦工、搬運車和升級工，數字為攜帶能量。':
    selectedView().room>=0?'點一下回全圖。':'點房間放大'
  for(const r of races) {
    const f=nearestFrame(r,cursor)||r.frames[0]
    paintChart(r)
    const tag=$('layer').value+'_'+$('view').value+'_'+f.tick
    if(r.tag===tag)continue
    r.tag=tag
    const station=draw(r,f)
    r.el.querySelector('.stat').textContent='T '+fmt(f.tick)+(cursor>=r.end?' · '+(r.info.status==='limit'?'到達上限':'結束'):'')
    const staff=[0,0]
    for(const room of f.rooms)for(const d of room.dots)if(d[0]===3)staff[d[4]]++
    const live=r.el.querySelector('.live')
    live.innerHTML='<table><thead><tr><th scope="col">起點</th><th scope="col">RCL</th><th scope="col">在場</th><th scope="col">升級工</th><th scope="col">累計升級</th><th scope="col">累計回運</th></tr></thead><tbody>'+
      f.scores.map((s,i)=>'<tr class="'+sideClass[i]+'"><th scope="row">'+sides[i]+'</th>'+
        [s.rcl,s.alive,staff[i],s.upgrades,s.returned].map(n=>'<td>'+fmt(n)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
    live.insertAdjacentHTML('beforeend',resources(r,f))
    if(station)live.append(Object.assign(document.createElement('small'),{className:'station',textContent:'▧ '+station}))
    for(const [i,s] of f.scores.entries())if(s.downgradeLoss)
      live.append(Object.assign(document.createElement('small'),{textContent:sides[i]+'降級累扣 '+fmt(s.downgradeLoss)+' '}))
  }
}
function pause() {
  playing=false
  cancelAnimationFrame(raf)
  $('play').textContent='▶ 播放'
  $('play').setAttribute('aria-pressed','false')
}
function seek(t) {
  if(!races.length)return
  cursor=Math.max(1,Math.min(t,lastTick()))
  render()
}
function bookmark() {
  if(races.length)history.replaceState(null,'',linkTo(currentSeed,cursor))
}
function jumpTo(t) {
  pause()
  seek(t)
  bookmark()
}
function step(dir) {
  if(!races.length)return
  jumpTo(dir>0?times.find(t=>t>cursor)||lastTick():times.findLast(t=>t<cursor)||1)
}
function frame(now) {
  if(!playing)return
  if(now-stamp>=48){
    seek(cursor+Math.min(250,now-stamp)*+$('rate').value/1000)
    stamp=now
  }
  if(cursor>=lastTick()){pause();bookmark()}
  else raf=requestAnimationFrame(frame)
}
$('play').onclick=()=>{
  if(!races.length)return
  if(playing){pause();bookmark();return}
  if(cursor>=lastTick())seek(1)
  playing=true
  $('play').textContent='Ⅱ 暫停'
  $('play').setAttribute('aria-pressed','true')
  stamp=performance.now()
  raf=requestAnimationFrame(frame)
}
$('slider').oninput=e=>{pause();seek(+e.target.value)}
$('slider').onchange=bookmark
$('next').onclick=()=>step(1)
$('back').onclick=()=>step(-1)
$('metric').onchange=updateSeries
$('view').onchange=$('layer').onchange=render
$('event').onchange=()=>{
  if($('event').value)jumpTo(+$('event').value)
  $('event').selectedIndex=0
}
$('seed').onchange=e=>goSeed(e.target.value)
function cycle(dir) {
  const list=currentList()
  if(!list.length)return
  const i=list.findIndex(([seed])=>seed===currentSeed)
  goSeed(list[(i+dir+list.length)%list.length][0])
}
$('prevSeed').onclick=()=>cycle(-1)
$('nextSeed').onclick=()=>cycle(1)
$('blindMode').onclick=()=>{if(!isBlind())goSeed(lastChoices.blind||blind[0]?.[0])}
$('trainingMode').onclick=()=>{if(isBlind())goSeed(lastChoices.training||training[0]?.[0])}
$('blindMetric').onchange=drawBoard
for(const b of $('routes').children)b.onclick=()=>{routeFilter=b.dataset.kind;drawBoard()}
$('blindRows').onclick=e=>{
  const a=e.target.closest('a')
  if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
  e.preventDefault()
  const end=a.hash.split('/').at(-1)
  goSeed(a.closest('tr').dataset.seed,/^\d+$/.test(end)?+end:null,true)
}
document.addEventListener('keydown',e=>{
  if(!races.length||e.altKey||e.ctrlKey||e.metaKey||['INPUT','SELECT','BUTTON','SUMMARY','A'].includes(e.target.tagName))return
  if(e.key===' '){e.preventDefault();$('play').click()}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}
})
window.addEventListener('hashchange',()=>{if(blind.length||training.length)showHash()})
fetch(linesMode?'lines.json':'manifest.json',{cache:'no-cache'}).then(res=>{
  if(!res.ok)throw Error('HTTP '+res.status)
  return res.json()
}).then(data=>{
  manifest=linesMode?followUp(data):data
  initBoard()
  showHash()
}).catch(e=>{$('note').textContent='無法讀取地圖清單。'+e.message})
