'use strict'
const $=id=>document.getElementById(id)
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:2}):'—'
const css=k=>getComputedStyle(document.documentElement).getPropertyValue('--'+k).trim()
const colors=[css('west'),css('east')],road=css('road'),sides=['西北','東南']
const tri=document.body.hasAttribute("data-triad")
const stress=!tri&&new URLSearchParams(location.search).get('stress')==='1'
if(tri){sides.push("東北");colors.push(css("violet"))}
const keys=tri?["single","expand"]:['v14b',stress?'cap':'v15'],labels=tri?['單城局','拓城局']:stress?['V14','排隊限車']:['V14','V15']
const end=tri?30000:stress?40000:70000
const names={build:'建倉',save:'儲備',grow:'發展',alert:'撤回',recover:'復產'}
const headings=stress?['首達 RCL 5','升級停頓最長','終局升級點']:['首達 RCL 5','終局持有能量','穩定回運耗時']
const headline=stress?['rcl5','longestGap','up40']:['rcl5','stock70','recovery']
const smaller=new Set(['rcl5','rcl4','longestGap','recovery','restartMine','restartReturn','ownRecovery'])
let data,seed,side=0,cursor=1,views=[],races=[],seq=0,request,ticks=[]
let play=false,stamp,raf=0,carry=0
const selectedView=()=>views[+$('view').value]||{room:-1}
const stock=s=>s.warehouse+s.bank+s.stored+s.carried+(s.cityBank||0)
const pair=(a,b)=>'<span class="old">'+fmt(a)+'</span><i>→</i><span class="new">'+fmt(b)+'</span>'
const stats=(id=seed,i=side)=>keys.map(k=>data[id][k].summary[i])
function comparison(key,x,y) {
  if(x==null||y==null)return x==null&&y==null?'兩版均未達':'只有 '+labels[+(x==null)]+' 達到'
  if(x===y)return '兩版相同'
  const win=smaller.has(key)?y<x:y>x
  return labels[+win]+(smaller.has(key)?' 快 ':' 多 ')+fmt(Math.abs(x-y))+(smaller.has(key)?' tick':'')
}
function result(){
  if(tri)return triResult()
  const [a,b]=stats()
  $('summary').innerHTML=headline.map((key,i)=>'<article><h3>'+headings[i]+'</h3><b>'+pair(a[key],b[key])+'</b><small>'+comparison(key,a[key],b[key])+'</small></article>').join('')
  let table='<table><thead><tr><th>起點</th>'+headings.map(h=>'<th>'+h+'</th>').join('')+'<th>'+(stress?'升級工零人樣本':'終局升級點')+'</th></tr></thead><tbody>'
  for(const id of Object.keys(data).reverse())for(const i of [0,1]){
    const [x,y]=stats(id,i)
    table+='<tr class="'+(seed===id&&side===i?'active':'')+'"><th><button data-pick="'+id+'/'+i+'" class="'+(i?'east':'west')+'">'+id+' '+sides[i]+'</button></th>'+
      [...headline,stress?'emptyWorkerSamples':'up70'].map(k=>'<td class="pair">'+pair(x[k],y[k])+'</td>').join('')+'</tr>'
  }
  $('scores').innerHTML=table+'</tbody></table>'
  $('detailTitle').textContent=seed+' '+sides[side]+' · 全場結算'
  const cards=stress?[
    ['人車與升級',[['首達 RCL 4','rcl4'],['首達 RCL 5','rcl5'],['最長升級停頓','longestGap'],['零升級工樣本','emptyWorkerSamples'],['T40,000 升級點','up40'],['孵化支出','spent40']],'T10,000 以後每 50 tick 檢查一次。零工樣本包含接班空窗。'],
    ['瓶頸附近的車流',[['基地附近平均車數','spawnCars'],['基地附近最多車數','peakCars'],['主礦平均積貨','avgPile'],['升級工缺能率 %','dry'],['平均每趟回運','perTrip'],['限車觸發次數','capped']],'車流和積貨在 T10,000 之後取樣，基地附近為兩格內。缺能率和回運以全場累計計算。']
  ]:[
    ['升級與累積',[['首達 RCL 4','rcl4'],['首達 RCL 5','rcl5'],['倉庫完工','storageReady'],['第一筆入庫','firstDeposit'],['T35,000 持有量','stock35'],['T45,000 持有量','stock45'],['T70,000 持有量','stock70'],['其中倉庫','vault70'],['其中孵化池','pool70'],['其中隨身','carried70'],['總採量','harvest70'],['累計升級點','up70'],['最長升級停頓','longestGap']],'持有量只計當下的能源。升級停頓按 T10,000 後的完整 50 tick 取樣區間計。'],
    ['停產與復工',[['外房曝險人次','exposure'],['外勤車曝險車次','carExposure'],['首次外房零人耗時','allHome'],['V15 車輛改派次數','reused'],['V15 礦工補位次數','replaced'],['停產前倉庫存量','vault35'],['停產末倉庫存量','vault45'],['停產期間主房採量','outageHarvest'],['停產期間孵化費','outageSpent'],['停產期間升級點','outageUp'],['首筆採礦耗時','restartMine'],['首筆回運耗時','restartReturn'],['穩定回運耗時','recovery'],['各自基準耗時','ownRecovery'],['停產前回運 / tick','rateBefore'],['最後回運 / tick','postRate']],'共同標準為每 tick 回運 '+fmt(a.reference*.9)+' 能源。前後運量各取 5,000 tick，復工時鐘在 T45,000 歸零。']
  ]
  const times={rcl4:0,rcl5:0,storageReady:0,firstDeposit:0,allHome:35000,restartMine:45000,restartReturn:45000,recovery:45000,ownRecovery:45000}
  function cell(k,n){
    return n!=null&&k in times?'<button data-t="'+(n+times[k])+'">'+fmt(n)+'</button>':fmt(n)
  }
  $('detail').innerHTML=cards.map(([h,rows,caption])=>'<article class="lab-panel"><h3>'+h+'</h3><table><thead><tr><th>指標</th><th>'+labels[0]+'</th><th>'+labels[1]+'</th></tr></thead><tbody>'+
   rows.map(([label,k])=>'<tr><th>'+label+'</th><td>'+cell(k, ['reused','replaced'].includes(k)?null:a[k])+'</td><td>'+cell(k,b[k])+'</td></tr>').join('')+'</tbody></table><small>'+caption+'</small></article>').join('')
}
function events(){
  if(tri)return triEvents()
  const select=$('event')
  select.replaceChildren(new Option('更多事件',''))
  const milestones={rcl3:'升到 RCL 3',rcl4:'升到 RCL 4',rcl5:'升到 RCL 5',storageSite:'倉庫動工',storage:'倉庫完工',savings:'首次入庫',allHome:'首次外房零人',restartMine:'復採',restartReturn:'首筆回運',reserved:'首次預約'}
  races.forEach((r,j)=>{
    const m=r.players[side].milestones
    const list=Object.entries(milestones).filter(([k])=>m[k]).map(([k,v])=>[m[k],v])
    if(r.meta.summary[side].recovery)list.push([45000+r.meta.summary[side].recovery,'穩定回運'])
    for(const [t,name] of list.sort((a,b)=>a[0]-b[0]))select.add(new Option(labels[j]+' '+name+' · T'+fmt(t),t))
  })
}
function buildViews(){
  const r=races[0],p=r.players[side]
  views=[{room:-1,label:'九房全圖'}]
  r.rooms.forEach((name,j)=>{
    const i=r.players.findIndex(x=>x.room===j),k=r.players.findIndex(x=>x.target===j)
    views.push({room:j,label:name+(i>=0?' · '+sides[i]+'主房':k>=0?' · '+sides[k]+'外礦':'')})
  })
  for(const [kind,xy,label] of [['spawn',p.spawn,'基地近景'],['controller',r.controllers[p.room],'升級區']])
    views.push({room:p.room,kind,x:xy[0],y:xy[1],side,label:sides[side]+label})
  for(const j of [p.room,p.target].filter(Number.isInteger))r.coords[j].forEach(([x,y],idx)=>views.push({room:j,x,y,idx,kind:'mine',label:r.rooms[j]+' 礦點 '+(idx+1)}))
  $('view').replaceChildren(...views.map((v,i)=>new Option(v.label,i)))
}
function mount(r,j){
  const card=$('panel').content.firstElementChild.cloneNode(true)
  $('maps').append(card)
  r.el=card
  r.map=card.querySelector('.map')
  r.bg=background(r)
  r.map.setAttribute('aria-label',labels[j]+' 地圖')
  r.map.onclick=e=>{
    const x=Math.min(2,Math.floor(e.offsetX*3/r.map.clientWidth)),y=Math.min(2,Math.floor(e.offsetY*3/r.map.clientHeight))
    $('view').value=selectedView().room<0?1+x+3*y:0
    render()
  }
  r.samplesByTick=new Map(r.frames.filter(f=>f.tick%500===0).map(f=>[f.tick,f]))
}
function updateSeat(){
  for(const el of $('seat').children)el.setAttribute('aria-pressed',String(+el.dataset.side===side))
  if(races.length!==2)return
  buildViews();result();events();render()
}
function chart(){
  if(races.length!==2)return
  const canvas=$('plot'),w=canvas.clientWidth,h=canvas.clientHeight
  if(w<1)return
  const dpr=Math.min(2,window.devicePixelRatio||1)
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
  }
  const g=canvas.getContext('2d'),key=$('metric').value
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h)
  const series=races.map(r=>Array.from(r.samplesByTick.values()).map(f=>{
    const s=f.scores[side],p=r.samplesByTick.get(f.tick-500)?.scores[side]
    if(key==='capital')return s.upgrades+stock(s)
    if(key==='total')return stock(s)
    if(['returned','upgrades','spent','harvested','cityHarvest'].includes(key))return (s[key]-(p?.[key]||0))/500
    return s[key]
  }))
  const max=Math.ceil(Math.max(1,...series.flat())*1.05)
  const x=t=>57+(w-78)*t/end,y=n=>h-25-(h-36)*n/max
  g.font='11px monospace'
  if(!tri&&!stress){g.fillStyle='#e264502e';g.fillRect(x(35000),8,x(45000)-x(35000),h-33)}
  g.fillStyle='#a4bbc6';g.textAlign='right';g.strokeStyle='#345060'
  for(const v of [0,max/2,max]){
    g.fillText(fmt(v),49,y(v)+3)
    g.beginPath();g.moveTo(57,y(v));g.lineTo(w-21,y(v));g.stroke()
  }
  g.textAlign='center'
  for(let t=0;t<=end;t+=w<540?end/4:10000)g.fillText(t?t/1000+'k':'0',x(t),h-6)
  series.forEach((values,i)=>{
    g.lineWidth=2;g.strokeStyle=css(i?'new':'old');g.beginPath()
    values.forEach((v,k)=>g.lineTo(x((k+1)*500),y(v)))
    g.stroke()
  })
  g.fillStyle='#efffff';g.fillRect(x(cursor)-.7,8,1.4,h-33)
  const k=Math.floor(cursor/500)-1
  $('tip').textContent=k<0?'首個取樣在 T500':'T'+fmt((k+1)*500)+'　'+labels[0]+' '+fmt(series[0][k])+'　'+labels[1]+' '+fmt(series[1][k])
}
function render(){
  if(races.length!==2)return
  $('slider').value=cursor
  $('clock').textContent='T '+fmt(cursor)
  $('trendTitle').textContent=sides[side]+' · '+$('metric').selectedOptions[0].textContent
  if(tri){triRender();chart();return}
  const cut=!stress&&cursor>35000&&cursor<=45000
  $('phase').textContent=stress?'雙通道壓力圖':cut?'外礦停產':cursor>45000?'已解封 '+fmt(cursor-45000)+' tick':'正常供應'
  $('phase').classList.toggle('blocked',cut)
  $('outage').hidden=!cut
  if(cut){
    const r=races[1],f=r.frames.findLast(f=>f.tick<=cursor)
    for(const [id,j] of [['lookTarget',r.players[side].target],['lookOther',side?7:1]]){
      const button=$(id)
      button.textContent=(id==='lookTarget'?'停產房 ':'另間鄰房 ')+r.rooms[j]+' · '+fmt(f.rooms[j].sources.reduce((a,b)=>a+b,0))+' 能源'
      button.onclick=()=>{$('view').value=j+1;render()}
    }
  }
  for(const b of document.querySelectorAll('.jumpbar [data-t]'))b.classList.toggle('active',+b.dataset.t===cursor)
  races.forEach((r,j)=>{
    const f=r.frames.findLast(f=>f.tick<=cursor)||r.frames[0]
    const tag=[f.tick,side,$('view').value,$('layer').value].join('/')
    if(r.tag===tag)return
    r.tag=tag;draw(r,f)
    const s=f.scores[side],log=r.samples.findLast(o=>o.tick<=f.tick)?.logistics[side]
    const b=log?.budget15
    r.el.querySelector('h2').textContent=labels[j]+' · '+sides[side]+' RCL '+s.rcl
    r.el.querySelector('h2').className=j?'new':'old'
    r.el.querySelector('.spread span').textContent=(j&&b?names[b.phase]+' · ':'')+'T '+fmt(f.tick)
    const cars=f.rooms[r.players[side].room].dots.filter(d=>[1,4].includes(d[0])&&d[4]===side)
    const [x,y]=r.players[side].spawn
    const close=cars.filter(d=>Math.max(Math.abs(d[1]-x),Math.abs(d[2]-y))<=2).length
    const rows=stress?[['基地旁車數',close],['主房總車數',cars.length],['升級工 WORK',s.work],['累計升級',s.upgrades],['孵化支出',s.spent],['回運總量',s.returned]]:
      [['持有能量',stock(s)],['倉庫',s.warehouse],['孵化池',s.bank+s.stored],['隨身',s.carried],['在外人數',s.away],['外房搬運車',s.awayCars],['升級工 WORK',s.work],['累計升級',s.upgrades]]
    const extra=stress?('雙通道 · 主房 '+r.rooms[r.players[side].room]):
      s.site?'倉庫建造中 · '+fmt(s.site)+' 施工點':b?'倉庫目標 '+fmt(b.target)+'　升級 WORK 目標 '+fmt(b.work):j?'尚未開始儲備':'V14 未建倉庫'
    r.el.querySelector('.live').innerHTML='<div>'+rows.map(([k,n])=>'<p>'+k+'<b>'+fmt(n)+'</b></p>').join('')+'</div><small>'+extra+'</small>'
  })
  chart()
}
function pause(){
  play=false;cancelAnimationFrame(raf);$('play').textContent='▶ 播放'
}
function seek(t){
  cursor=Math.max(1,Math.min(end,Math.round(t)))
  render()
}
function animate(t){
  if(!play)return
  carry+=Math.min(180,t-stamp)*Number($('speed').value)/1000
  if(carry>=1){seek(cursor+Math.floor(carry));carry%=1}
  stamp=t
  if(cursor===end)pause()
  else raf=requestAnimationFrame(animate)
}
function jump(t){pause();seek(t)}
function step(d){
  const t=d>0?ticks.find(t=>t>cursor):ticks.findLast(t=>t<cursor)
  if(t)jump(t)
}
function updateLink(){
  history.replaceState(null,'','#'+[seed,side,cursor].join('/'))
}
function selectSide(i){
  const old=selectedView()
  side=i;updateSeat()
  if(old.kind==='spawn'||old.kind==='controller')$('view').value=old.kind==='spawn'?10:11
  else if(races[0]?.players.some(p=>p.room===old.room))$('view').value=races[0].players[i].room+1
  render();updateLink()
}
async function openRace(id,i,t){
  pause()
  if(seed===id&&races.length===2){
    selectSide(i);seek(t);updateLink();return
  }
  const section=['#economy','#audit','#report'].includes(location.hash)?location.hash:null
  const n=++seq
  request?.abort();request=new AbortController()
  seed=id;side=i;cursor=t
  if(!tri)$('seed').value=id
  $('note').textContent='正在讀取 '+id+' 兩場回放…'
  $('viewer').inert=true
  $('maps').replaceChildren()
  races=[]
  try{
    const loaded=await Promise.all(keys.map(async key=>{
      const meta=data[id][key],res=await fetch(meta.path,{signal:request.signal})
      if(!res.ok)throw Error('回放 '+res.status)
      const stream=res.body.pipeThrough(new DecompressionStream('gzip'))
      const race=await new Response(stream).json()
      if(race.frames.at(-1).tick!==end||String(race.seed)!==id||race.variant!==key)throw Error('場次不符')
      race.meta=meta
      return race
    }))
    if(seq!==n)return
    races=loaded
    ticks=[...new Set(races.flatMap(r=>r.frames.map(f=>f.tick)))].sort((a,b)=>a-b)
    races.forEach(mount);updateSeat();seek(t)
    $('viewer').inert=false
    $('note').textContent=''
    if(section&&document.querySelector(section)){
      requestAnimationFrame(()=>document.querySelector(section).scrollIntoView({block:'start',behavior:'instant'}))
    }else updateLink()
  }catch(e){
    if(n!==seq)return
    $('note').textContent='讀取失敗，請重新整理。'+e.message
  }
}
function hash(){
  const [raw,i,t]=location.hash.slice(1).split('/')
  if(tri){openRace('11989',['0','1','2'].includes(i)?+i:1,+t>0?+t:15000);return}
  openRace(data[raw]?raw:'906579',+i===1?1:0,Number.isFinite(+t)&&+t>0?+t:stress?29000:35001)
}
function setupStress(){
  document.title='V14 雙通道壓力測試 · Screeps Lab'
  document.querySelector('.hero .kicker').textContent='V14　/　40,000 TICKS'
  document.querySelector('.hero h1').textContent='礦口塞車時，還要增派搬運車嗎？'
  document.querySelector('.hero p').textContent='906579 的兩側基地各加 16 格岩壁，保留原路和兩個主要通道。全程有外礦供應。'
  document.querySelector('.jump').textContent='看兩個起點的結果 ↓'
  $('seed').replaceChildren(new Option('906579　雙通道','906579'))
  $('seed').disabled=true
  $('slider').max=end
  const buttons=document.querySelectorAll('.jumpbar [data-t]')
  ;[1,10000,20000,27000,29000,40000].forEach((t,i)=>{
    buttons[i].dataset.t=t;buttons[i].textContent=i===0?'開局':i===5?'結算':'T'+fmt(t)
  })
  document.querySelector('.hero + .chooser #phase').textContent='無停產'
  document.querySelector('.legend .vault').textContent='□ 主要通道'
  document.querySelector('.legend .blocked').hidden=true
  document.querySelector('.trend .legend .new').textContent='━ 排隊限車'
  document.querySelector('.trend .legend .blocked').hidden=true
  $('metric').value='work'
  document.querySelector('#metric option[value="warehouse"]').remove()
  document.querySelector('#report small').textContent='每格由原版 V14 → 排隊時限制擴編。兩組各跑同圖一局。'
  document.querySelector('#report h2').textContent='兩個起點的結果'
  const links=document.querySelectorAll('#report a')
  links[0].href='stress.csv'
  links[1].textContent='回到 V15 斷礦實驗 →';links[1].href='./';links[1].removeAttribute('download')
  document.querySelector('footer').innerHTML='<h2>這輪怎麼測？</h2><p>兩組使用相同瓶頸地形、原選址與初始路徑。西北主房在 y=9 的第 11 至 28 格只留 x=18、20 兩個開口。東南主房旋轉 180 度。單位也可以繞行。維持供應 40,000 tick，沒有引入 V15 撤車、支出或 Storage。</p><p>每條本地礦線在 240 次觀測週期內至少取得 120 次有效樣本，其中多車等貨比例超過 70/240。此時若積貨規則要求超過 V13 估計值，而動態估計不超過該值，就暫停加車，並保留動態減車。觸發以每條礦線每 tick 最多一次計，並非孵化次數。</p><div class="links"><a href="stress.json">回放清單</a><a href="https://github.com/jonathanttt/screeps/tree/experiment/v15-resilience/experiments/v15/stress">地形與條件 ↗</a><a href="./">V15 實驗 →</a></div>'
  $('stressLink').href='./';$('stressLink').textContent='回到 V15 回放 →'
}
if(!tri)$('seed').onchange=e=>openRace(e.target.value,side,cursor)
$('seat').onclick=e=>{const i=e.target.dataset.side;if(i!=null)selectSide(+i)}
$('view').onchange=$('layer').onchange=render
$('metric').onchange=render
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1)
$('play').onclick=()=>{
  if(play){pause();return}
  if(cursor===end)seek(1)
  carry=0;play=true;stamp=performance.now();$('play').textContent='Ⅱ 暫停'
  raf=requestAnimationFrame(animate)
}
$('plot').onclick=e=>jump((e.offsetX-57)*end/($('plot').clientWidth-78))
$('slider').oninput=e=>jump(+e.target.value)
$('link').onclick=async()=>{
  updateLink()
  try{
    await navigator.clipboard.writeText(location.href)
    $('link').textContent='已複製'
  }catch{$('link').textContent='請複製網址列'}
  setTimeout(()=>$('link').textContent='複製連結',1800)
}
$('event').onchange=e=>{if(e.target.value)jump(+e.target.value);e.target.value=''}
$('viewer').onclick=e=>{
  const el=e.target.closest('[data-t],[data-pick]')
  if(!el)return
  if(el.dataset.pick){
    const [id,i]=el.dataset.pick.split('/')
    openRace(id,+i,cursor)
  }else jump(+el.dataset.t)
  if(el.closest('#report'))document.querySelector('.chooser').scrollIntoView()
}
window.addEventListener('resize',chart)
window.addEventListener('hashchange',()=>{if(data&&/^#\d+/.test(location.hash))hash()})
if(stress)setupStress()
fetch(tri?'tri.json':stress?'stress.json':'manifest.json',{cache:'no-cache'}).then(r=>{
  if(!r.ok)throw Error('HTTP '+r.status)
  return r.json()
}).then(d=>{
  data=d
  if(!tri)$('conclusion').textContent=stress?document.body.dataset.stress:document.body.dataset.race
  hash()
}).catch(e=>{$('note').textContent='讀取清單失敗。'+e.message})
