'use strict'
const $ = id => document.getElementById(id)
const fmt = n => Number.isFinite(n) ? n.toLocaleString('en-US',{maximumFractionDigits:2}) : '—'
const at = t => 'T'+fmt(t)
const signed = n => (n>0?'+':'')+fmt(n)
const nameOf = v => ({O:'V21.O',P:'V21.P',V22:'V22'})[v]
const badge = v => '<b class="'+(v<0?'bad':'good')+'">'+signed(v)+'</b>'
const table = (cols,rows) => '<table><thead><tr>'+cols.map(c=>'<th>'+c+'</th>').join('')+
  '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const options = (el,entries) => el.replaceChildren(...entries.map(([id,text]) => new Option(text,id)))
const makeButton = (text,click) => {
  const b=document.createElement('button')
  b.textContent=text
  b.onclick=click
  return b
}
const colors = {'V18.C':'#ffc574','V21.A':'#78e8bf','V10':'#87baff'}
const curves = ['#007253','#245da2','#ad5600']
const label = i => [nameOf(current.variant),'V10','Counter+'][current.roles.indexOf(i)]
const names = {score:'總分',rate:'短窗可支配 / tick',long:'20k 可支配 / tick',busy:'孵化忙碌 %',regions:'外採房數',
  delivered:'外礦交貨',rcl:'RCL',upgrades:'升級投入',spawn:'孵化費',military:'軍費',losses:'戰損隻數',liquid:'流動能源',storage:'Storage'}
const strategy = {bootstrap:'建立產線', rebuild:'恢復生產',emergency:'緊急應變',recover:'重返歷史等級',conserve:'收緊支出',
  defend:'保護運輸',sprint:'衝刺升級',expand:'擴張',economy:'穩定經營'}
const reasons = {opening:'開局先讓基本產線運作。', broken:'生產鏈中斷，核心人力優先。',attack:'主房遭到威脅，戰時調度接管。',
  downgrade:'曾經降級，先恢復原有科技。',deficit:'估計收入或接班儲備不足。',busy:'孵化排程過滿，暫緩新投資。',
  convoy:'路線風險升高，優先保護物流。',unlock:'有機會在短期內解鎖下一階段。',surplus:'有可開發的外礦與剩餘產能。',balance:'維持現行生產與升級。'}
const axes = {economy:'收入能力',capacity:'孵化空檔',territory:'外礦機會',tech:'當級進度',military:'軍事壓力',resilience:'接班儲備'}
let index, current, tri, frame, time, epoch=0, playback=0
const lookup = (seed,v) => index.matches.find(r => r.seed===seed && r.variant===v)
const allRuns = seed => index.variants.map(v => lookup(seed,v))
const paired = tick => index.seeds.map(allRuns).filter(group => group.every(r => r?.checkpoints[tick] && (tick!==index.ticks || r.complete)))

function compare() {
  const tick=+$('horizon').value, groups=paired(tick), final=tick===index.ticks
  const count=groups.length
  $('scope').textContent=(final?'終局對照':'中途觀測，尚未判勝負')+'　·　'+count+' 張地圖的三個版本都已記錄到 '+at(tick)
  const sample=(j,role=0)=>groups.map(g => g[j].checkpoints[tick][role])
  const mean=(data,k)=>data.every(s => Number.isFinite(s[k])) ? data.reduce((sum,s) => sum+s[k],0)/count : null
  const cols=['策略','平均總分','5k 收入 / tick','20k 收入 / tick','忙碌率','外採房','升級投入','達 RCL 5','軍費','戰損','流動能源','Storage']
  const compareRows=[...index.variants.map((v,i)=>[nameOf(v),i,0]),['Counter+',0,2]].map(([name,j,role]) => {
    const avg=k=>fmt(mean(sample(j,role),k))
    const reached=groups.filter(g => g[j].rcl5[role] && g[j].rcl5[role]<=tick).length
    return [name,avg('score'),avg('rate'),avg('long'),avg('busy')+'%',avg('regions'),avg('upgrades'),
      reached+'/'+count,avg('military'),avg('losses'),avg('liquid'),avg('storage')]
  })
  $('scores').innerHTML=table(cols,compareRows)
  const lead=(j,role=0)=>mean(sample(0),'score')-mean(sample(j,role),'score')
  let summary='V22 平均總分差　對 O '+badge(lead(1))+'　對 P '+badge(lead(2))+'　對 Counter+ '+badge(lead(0,2))
  if(final){
    const wins=groups.filter(g => {
      const score=g[0].checkpoints[tick][0].score
      return score > Math.max(g[1].checkpoints[tick][0].score,g[2].checkpoints[tick][0].score,g[0].checkpoints[tick][2].score)
    }).length
    summary+='。其中 '+wins+' / '+count+' 張圖同時高於 O、P 和同場的 Counter+。'
  }
  $('takeaway').innerHTML=summary
}

function report(){
  const done=index.matches.filter(r=>r.complete).length
  const slots=index.seeds.length*index.variants.length
  const progress=index.matches.reduce((sum,r)=>sum+r.n,0)
  $('progress').innerHTML='<strong>'+done+' / '+slots+' 場完賽</strong><progress aria-label="已記錄的總 tick" value="'+progress+
    '" max="'+index.ticks*slots+'"></progress><span>'+fmt(progress)+' / '+fmt(index.ticks*slots)+' tick</span><span>'+
    (index.matches.length-done)+' 場有中途回放</span>'
  const horizons=[...new Set(index.matches.flatMap(r => Object.keys(r.checkpoints).map(Number)))].filter(t => paired(t).length).sort((a,b)=>b-a)
  if(horizons.length){
    options($('horizon'),horizons.map(t=>[t,at(t)]))
    $('horizon').onchange=()=>{
      compare()
      const t=+$('horizon').value
      const cohorts=paired(t)
      const group=cohorts.find(g=>g[0].seed===current?.seed)||cohorts[0]
      const row=group.find(r=>r.variant===current?.variant)||group[0]
      if(tri && current===row)seek(t)
      else load(row,t)
    }
    compare()
    $('summary').hidden=false
  } else $('progress').append('等同一張圖的三個版本都留下觀測，再比較發展。')
  const rows=index.seeds.map(seed=>[seed,...allRuns(seed).map(r=>{
    if(!r)return '<span class="muted">待收錄</span>'
    const a=r.checkpoints[r.n]
    return '<button aria-label="'+nameOf(r.variant)+' · '+seed+'" data-seed="'+seed+'" data-version="'+r.variant+'">'+
      (r.complete?badge(a[0].score-a[2].score):at(r.n))+' ↗</button>'
  })])
  $('matches').innerHTML=table(['種子',...index.variants.map(nameOf)],rows)
  $('matches').onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    load(lookup(+b.dataset.seed,b.dataset.version))
    $('field').scrollIntoView()
  }
  $('csv').hidden=!index.matches.length
}

function plot(){
  const el=$('trend'),c=el.getContext('2d'),key=$('metric').value,w=el.width,h=el.height
  c.clearRect(0,0,w,h)
  const paths=current.roles.map(i=>tri.frames.filter(f=>f.obs[i][key]!=null).map(f=>[f.tick,f.obs[i][key]]))
  const values=paths.flat().map(p=>p[1])
  if(!values.length){$('chartnote').textContent='滿 20,000 tick 才有長窗資料。';return}
  const top=Math.max(1,...values),bottom=Math.min(0,...values)
  const x=t=>14+(w-28)*t/current.n,y=v=>h-36-(v-bottom)*(h-72)/(top-bottom)
  c.lineWidth=2
  for(const n of [top,0,bottom]){
    c.strokeStyle=n?'#e1e5e9':'#adbbcd'
    c.beginPath();c.moveTo(14,y(n));c.lineTo(w-14,y(n));c.stroke()
  }
  paths.forEach((pairs,j)=>{
    c.strokeStyle=curves[j];c.lineWidth=4;c.beginPath()
    for(const [t,v] of pairs)c.lineTo(x(t),y(v))
    c.stroke()
  })
  c.strokeStyle='#1c3052aa';c.lineWidth=2;c.beginPath();c.moveTo(x(time),8);c.lineTo(x(time),h-32);c.stroke()
  c.font='23px system-ui';c.fillStyle='#425374';c.fillText(fmt(top),14,25);c.fillText(fmt(bottom),14,h-6)
  c.textAlign='right';c.fillText(at(current.n),w-14,h-6);c.textAlign='left'
  $('chartnote').textContent='點圖跳轉時間。'+names[key]+'　'+current.roles.map(i=>label(i)+' '+fmt(frame.obs[i][key])).join('　')
}

function explain(){
  const d=frame.v22
  const visible=current.variant==='V22'&&!!d
  $('axes').hidden=$('orders').hidden=!visible
  $('decision').textContent=visible?'V22 · '+(strategy[d.mode]||d.mode):nameOf(current.variant)+' 觀測筆記'
  $('since').textContent=visible&&d.since?'自 '+at(d.since):''
  if(!visible){
    const m=frame.obs[current.roles[0]]
    $('why').textContent=current.variant==='V22'?'這一幀沒有編排紀錄。':'這場是對照組，沒有 V22 的評分與指令。'
    $('meaning').textContent='最近外採 '+m.regions+' 房，孵化忙碌 '+fmt(m.busy)+'%，流動能源 '+fmt(m.liquid)+'。'
    return
  }
  $('why').textContent=(reasons[d.reason]||d.reason)+' 編排者估算每 tick 餘額 '+fmt(d.net)+'，近期孵化佔用 '+fmt(d.load)+'%。'
  $('axes').innerHTML=Object.entries(axes).map(([k,text])=>'<div>'+text+' <b>'+fmt(d.axes[k])+'</b>'+
    '<meter min="0" max="100" aria-label="'+text+'" value="'+Number(d.axes[k])+'"></meter></div>').join('')
  $('meaning').textContent='0–100 為 V22 自評。軍事壓力越高越危險，孵化空檔越高越有餘裕。估計期間與下方實測帳本不同。'
  $('orders').textContent='允許項目　'+([d.grow&&'開新線',d.invest&&'組合投資',d.vault&&'建倉'].filter(Boolean).join('、')||'暫不開線、投資或建倉')+
    '。升級目標 '+fmt(d.work)+' WORK，儲備目標 '+fmt(d.buffer)+'，基礎軍費上限 '+fmt(d.army)+' / 600 tick。'
}

function jump(k){
  k=Math.min(tri.frames.length-1,Math.max(0,Math.round(k)))
  frame=tri.frames[k]
  time=frame.tick
  $('time').value=k
  $('now').textContent=at(time)+' / '+fmt(current.n)+(current.complete?'':' · 中途')
  $('asof').textContent=at(time)+' · '+current.seed
  $('live').innerHTML=table(['玩家','總分','RCL','5k 收入 / tick'],current.roles.map((i,j)=>{
    const m=frame.obs[i]
    return ['<span style="color:'+curves[j]+'">'+label(i)+'</span>',fmt(m.score),m.rcl,fmt(m.rate)]
  }))
  $('readings').innerHTML=table(['玩家',...Object.values(names)],current.roles.map(i=>
    [label(i),...Object.keys(names).map(key=>fmt(frame.obs[i][key]))]))
  drawMap();plot();explain()
  if(!playback)link()
}
function link(){
  if(tri)history.replaceState(null,'','#'+[current.variant,current.seed,time,$('zoom').value].join('/'))
}
function stop(){
  cancelAnimationFrame(playback)
  playback=0
  $('play').textContent='播放'
}
function seek(t){
  stop()
  jump(t/100)
}
$('play').onclick=()=>{
  if(playback){stop();link();return}
  if(time>=current.n)jump(0)
  let last=performance.now(),target=time
  $('play').textContent='暫停'
  function run(now){
    target+=(now-last)*Number($('speed').value)/1000
    last=now
    if(target>=current.n){seek(current.n);return}
    if(Math.floor(target/100)>+$('time').value)jump(Math.floor(target/100))
    playback=requestAnimationFrame(run)
  }
  playback=requestAnimationFrame(run)
}
$('time').oninput=()=>{stop();jump(+$('time').value)}
$('trend').onclick=e=>{
  const box=e.currentTarget.getBoundingClientRect()
  seek(((e.clientX-box.left)*940/box.width-14)/912*current.n)
}
$('zoom').onchange=()=>{drawMap();link()}
$('world').onclick=e=>{
  const box=e.currentTarget.getBoundingClientRect()
  const room=Math.floor((e.clientX-box.left)*3/box.width)+3*Math.floor((e.clientY-box.top)*3/box.height)
  $('zoom').value=+$('zoom').value===-1 ? room : -1
  $('zoom').onchange()
}
$('metric').onchange=plot
options($('metric'),Object.entries(names))

function alertStatus(text){
  $('status').hidden=false
  $('status').textContent=text
}
async function load(row,atTick,room=-1){
  const id=++epoch
  stop()
  tri=null
  $('accounts').hidden=$('replay').hidden=true
  $('field').hidden=false
  if(!row){alertStatus('這場比賽尚未收錄，請從下方選擇已發布場次。');return}
  current=row
  $('seed').value=row.seed
  $('sides').replaceChildren(...index.variants.map(v=>{
    const match=lookup(row.seed,v)
    const b=makeButton(nameOf(v),()=>load(match,time))
    b.disabled=!match
    b.setAttribute('aria-pressed',v===row.variant)
    return b
  }))
  alertStatus('讀取 '+nameOf(row.variant)+' · '+row.seed+'…')
  try{
    const scene=await read({...row,file:row.file+'?v='+row.sha.slice(0,12)})
    if(id!==epoch)return
    tri=scene
    $('status').hidden=true
    $('accounts').hidden=$('replay').hidden=false
    $('candidate').textContent='● '+nameOf(row.variant)
    $('time').max=scene.frames.length-1
    options($('zoom'),[[-1,'九房全圖'],...scene.rooms.map((r,i)=>[i,r])])
    $('zoom').value=scene.rooms[room]?room:-1
    const stops=new Map([[1,'開局']])
    for(const t of [5000,10000,20000,40000,60000])if(t<row.n)stops.set(t,at(t))
    stops.set(row.n,row.complete?'終局':'最新影格')
    $('jumps').replaceChildren(...Array.from(stops,([t,name])=>makeButton(name,()=>seek(t))))
    const modes=new Map()
    for(const f of scene.frames)if(f.v22 && !modes.has(f.v22.mode))modes.set(f.v22.mode,f.tick)
    $('events').replaceChildren(...Array.from(modes,([mode,t])=>makeButton('首見'+(strategy[mode]||mode),()=>seek(t))))
    seek(atTick || row.n)
  }catch(e){if(id===epoch)alertStatus('無法讀取這一局。'+e.message)}
}
function route(){
  const [v,seed,t,r]=location.hash.slice(1).split('/')
  if(index.variants.includes(v))return load(lookup(+seed,v),Number(t),Number(r)).then(()=>$('field').scrollIntoView())
  if(!tri){
    const row=index.matches.find(r=>r.variant==='V22') || index.matches[0]
    if(row) {
      const section = ['results','method','field','summary'].includes(v) && $(v)
      load(row).then(()=>{
        if(!section)return
        history.replaceState(null,'','#'+v)
        section.scrollIntoView()
      })
    }
  }
}
fetch('manifest.json',{cache:'no-cache'}).then(r=>{
  if(!r.ok)throw Error('HTTP '+r.status)
  return r.json()
}).then(data=>{
  index=data
  report()
  if(!index.matches.length)return
  const live=index.seeds.filter(s=>allRuns(s).some(Boolean))
  options($('seed'),live.map(seed=>[seed,seed]))
  $('seed').onchange=()=>load(lookup(+$('seed').value,current?.variant)||allRuns(+$('seed').value).find(Boolean),time)
  route()
  window.addEventListener('hashchange',route)
}).catch(e=>{$('progress').textContent='比賽紀錄無法載入。'+e.message})
