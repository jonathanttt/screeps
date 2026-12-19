'use strict'
const trial=new URLSearchParams(location.search).get('short')
const $=id=>document.getElementById(id)
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:2}):'—'
const css=name=>getComputedStyle(document.documentElement).getPropertyValue('--'+name).trim()
const sides=['西北','東南'],colors=[css('west'),css('east')],road=css('road')
const accent=[css('old'),css('new')],classes=['old','new']
// Shared V15 map renderer. There is no supply interruption or artificial gate.
const stress=false
const body=(headers,rows)=>'<table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+
  '</tr></thead><tbody>'+rows.join('')+'</tbody></table>'
const row=(title,values,style='')=>'<tr class="'+style+'"><th>'+title+'</th>'+values.map(v=>'<td>'+v+'</td>').join('')+'</tr>'
const sum=items=>items.reduce((a,b)=>a+b,0)
const meet=s=>s.under30000===1
const count=items=>items.filter(Boolean).length
const near=([x,y],[a,b],d)=>Math.max(Math.abs(x-a),Math.abs(y-b))<=d
const jumpKey=(id,i)=>id+'/'+i
let data,study,keys,labels,points,seed,side=0,races=[],views=[],ticks=[],cursor=1,end=30000
let play=false,stamp,raf,carry,serial=0,request
const selectedView=()=>views[+$('view').value]||{room:-1}
const scores=(id=seed,i=side)=>keys.map(v=>data[id][v].summary[i])
const showTime=s=>s.rcl5?'T'+fmt(s.rcl5):'差 '+fmt(s.missing)+' 點'
const duration=s=>s.rcl5==null?'—':fmt(s.duration45)
function overall(){
  $('round').textContent='V16　/　本機官方引擎　/　'+(study.seeds.length===study.planned?study.planned+' 張盲測圖':'進行中 · '+study.seeds.length+' / '+study.planned+' 張')
  $('overall').innerHTML=keys.map((v,j)=>{
    const sideList=points.map(p=>p.both[j])
    const passes=count(sideList.map(meet)),n=sideList.length
    const pairs=count(study.seeds.map(id=>data[id][v].summary.every(meet)))
    const inclusive=count(sideList.map(s=>s.by30000))
    const overview=study.seeds.length<study.planned?'尚未結算':
      passes>=study.stable.seats?'達到起點目標':'未達起點目標'
    return '<article class="lab-panel '+classes[j]+'"><div class="headline"><h2>'+labels[j]+'</h2>'+
      '<b>'+fmt(100*passes/n)+'%</b><span>'+passes+' / '+n+' 個起點達標</span></div>'+
      '<small>'+overview+' · 同圖兩家皆過關 '+pairs+' / '+study.seeds.length+' 張 · 含 T30,000 共 '+inclusive+' 個起點</small></article>'
  }).join('')
  const firstBy=i=>count(points.map(p=>(p.both[i].rcl5??Infinity)<(p.both[1-i].rcl5??Infinity)))
  const failed=count(points.map(p=>!p.both.some(s=>s.rcl5)))
  const sameTick=n=>n.both[0].rcl5&&n.both[0].rcl5===n.both[1].rcl5
  const pairs=labels.map((label,i)=>label+' 有 '+firstBy(i)+' 個起點先升到 5')
  $('paired').textContent=pairs.join('，')+'。同時達成 '+count(points.map(sameTick))+' 個，兩組都沒升到 5 的有 '+failed+' 個。'
  const avg=a=>a.length?sum(a)/a.length:null
  const windows=keys.map((v,i)=>points.map(p=>p.both[i].first10k).filter(Boolean))
  const metrics=[['採量 / tick','harvest'],['外礦回運 / tick','haul'],['孵化費 / tick','spawn'],['升級點 / tick','upgrade'],['主礦積貨','mineGround'],['外房地面能源','outsideGround'],['升級區空手率 %','emptyPct']]
  $('aggregate').innerHTML=body(['每起點平均',...labels.map((s,i)=>s+' · '+windows[i].length+' 處')],metrics.map(([title,k])=>
    row(title,windows.map(list=>fmt(avg(list.map(a=>a[k]).filter(Number.isFinite)))))))
  const same=k=>count(points.map(p=>p.both[0][k]!=null&&p.both[0][k]===p.both[1][k]))
  $('opening').textContent='兩組在 '+same('rcl3')+' / '+points.length+' 個起點同時升到 RCL 3，'+same('rcl4')+' / '+points.length+' 個起點同時升到 RCL 4。'
}
function search(){
  const s=study.shortlist
  $('searchText').textContent='先在已知地圖 '+s.seed+' 進行 '+s.ranking.length+' 組短測。用 T'+fmt(s.start)+' 至 T'+fmt(s.end)+
    ' 的每 tick 升級點評分，雙側平均占 60%，較慢的一側占 40%。取前兩組後才抽盲測地圖。'
  $('baseline').textContent='同圖 V14b 對照分數為 '+fmt(s.baseline.score)+'，未參加選拔。各設定同時調整多項參數，無法把差異歸因於單一改動。'
  $('rank').innerHTML=body(['短測名次','西北升級 / t','東南升級 / t','分數','額外 CARRY','WORK 目標','WORK 保底','提前接班','補能上限'],s.ranking.map((d,i)=>{
    const j=keys.indexOf(d.variant)
    const p=d.config
    return row('<a href="./?short='+d.variant+'#906579/0/15000">'+(i+1)+'　'+d.variant.toUpperCase()+' 組 ↗</a>',[...d.seats.map(q=>fmt(q.rate)),fmt(d.score),p.local,p.work,p.floor,p.lead,p.refill],classes[j]||'')
  }))
}
function table(){
  const options={all:()=>true,any:p=>p.n<2,neither:p=>!p.n,one:p=>p.n===1,both:p=>p.n===2}
  const list=points.filter(options[$('filter').value])
  if($('order').value==='deficit')list.sort((a,b)=>b.maxGap-a.maxGap)
  if($('order').value==='earliest')list.sort((a,b)=>a.time-b.time)
  $('matchCount').textContent=list.length+' / '+points.length+' 個起點'
  const rows=list.map(p=>{
    const [a,b]=p.both
    const button='<button data-pick="'+jumpKey(p.seed,p.side)+'" class="'+(p.side?'east':'west')+'">'+p.seed+' '+sides[p.side]+'</button>'
    const lead=!a.rcl5&&!b.rcl5?'皆未升 5':a.rcl5===b.rcl5?'同時':!a.rcl5||!b.rcl5?'僅 '+labels[+!a.rcl5]+' 升 5':
      labels[+(b.rcl5<a.rcl5)]+' 快 '+fmt(Math.abs(a.rcl5-b.rcl5))
    return row(button,[...p.both.map(s=>'<span class="'+(meet(s)?'pass':'blocked')+'">'+showTime(s)+'</span>'),lead,duration(a),duration(b)],p.seed===seed&&p.side===side?'active':'')
  })
  $('scores').innerHTML=rows.length?body(['地圖與起點',...labels.map(s=>s+' · 首達 5'),'同側比較',...labels.map(s=>s+' · 4→5 耗時')],rows):'<p>沒有符合篩選條件的起點。</p>'
}
function detail(){
  const key=$('window').value,raw=scores(),values=raw.map(s=>s[key])
  const sections=[
    ['能源流向 · 每 tick',[['採集總量','harvest'],['外礦採量','remote'],['外礦回運','haul'],['孵化費用','spawn'],['施工費用','build'],['升級點','upgrade']]],
    ['物流與升級工 · 每 50 tick 取樣',[['主礦積貨均值','mineGround'],['外房地面能源','outsideGround'],['基地旁平均車數','spawnCars'],['升級區平均人數','station'],['升級區空手率 %','emptyPct'],['最長升級停頓','longestGap']]]
  ]
  $('detailTitle').textContent=seed+' '+sides[side]+' · '+(key==='from3'?'RCL 3 → 4':'升上 RCL 4 後')
  $('detail').innerHTML=sections.map(([title,items],j)=>'<article class="lab-panel"><h3>'+title+'</h3>'+
    body(['指標',...labels],[...items.map(([name,k])=>row(name,values.map(s=>fmt(s?.[k])))),
      j?row('樣本數',values.map(s=>fmt(s?.samples))):row('觀察長度',values.map(s=>fmt(s?.ticks)))])+'</article>').join('')
  $('windowHint').textContent=trial?'T13,000–18,000 與 V14b 同側比較。舊回放沒有 WORK 記錄。首次與終止點的差值用於計算期間總量。':(key==='from3'?'從升到 RCL 3 起計，至升上 RCL 4 或終局。此階段兩組沿用同一套規則。':key==='from4'?'兩局分別取自身的 RCL 4 階段。未升到 5 時，取到最後一幀。':
    '從升到 RCL 4 後第一個 50 tick 整點開始。階段不足一萬 tick 不納入，顯示破折號。')+
    '回運量包含在採量中。基地旁指距 Spawn 兩格內，停頓只計完整 50 tick 區間。'
}
function stages(){
  $('stageTitle').textContent=seed+' '+sides[side]+' · 分段耗時'
  $('durations').innerHTML=scores().map((s,j)=>{
    let segments='',last=0
    for(const [k,t] of [s.rcl3,s.rcl4,s.rcl5].entries()){
      const n=t??s.end
      if(n>last)segments+='<button data-t="'+n+'" class="leg leg'+k+(t?'':' unfinished')+'" style="width:'+100*(n-last)/study.limit+
        '%" title="'+(t?'升到 RCL '+(k+3):'未完成')+' · T'+fmt(n)+'">'+fmt(n-last)+'</button>'
      last=n
      if(!t)break
    }
    return '<div class="stage-row"><b class="'+classes[j]+'">'+labels[j]+'</b><div class="track">'+segments+
      '</div><strong class="'+(meet(s)?'pass':'blocked')+'">'+showTime(s)+'</strong></div>'
  }).join('')
  const required=scores().map((s,j)=>labels[j]+' '+fmt(s.required)).join('、')
  const explain=(s,j)=>{
    const rate=s.from4?.upgrade
    if(!(s.required>0&&rate>0))return labels[j]+' 缺少完整的 RCL 4 資料'
    const progress=labels[j]+' 每 tick 需 '+fmt(s.required)+'，實際 '+fmt(rate)
    if(s.rcl5)return progress+(s.rcl5===30000?'，剛好在截止時完成':'，早 '+fmt(30000-s.rcl5)+' tick 完成')
    return progress+'，以原速補完約需 '+fmt(Math.ceil(s.missing/rate))+' tick'
  }
  $('stageNote').textContent=trial?'T18,000 就結束短測。從升到 4 時算起，若要在 T30,000 升到 5，每 tick 需要 '+required+' 點。':
    'RCL 4 到 5 以 T30,000 為截止時刻。'+scores().map(explain).join('。')+'。斜紋表示未完成的階段，補完時間只按現有速度估算。'
}
function metric(r,f,i){
  const p=r.players[i],room=f.rooms[p.room],s=f.scores[i]
  const workers=room.dots.filter(([role,x,y,n,id])=>role===3&&id===i&&near([x,y],r.controllers[p.room],3))
  const empty=count(workers.map(d=>d[3]===0))
  return {outside:sum(f.rooms[p.target].piles.map(d=>d[2])),pile:sum(room.piles.filter(x=>r.coords[p.room].some(y=>near(x,y,1))).map(x=>x[2])),
    empty:workers.length?100*empty/workers.length:null,workers:workers.length,
    work:s.work,total:s.upgrades,pool:s.bank+s.stored}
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
    render();updateLink()
  }
  const samples=r.frames.filter(f=>f.tick%500===0||f.tick===r.end)
  r.chart=[0,1].map(i=>samples.map((f,n)=>{
    const last=samples[n-1],t=f.tick-(last?.tick||0),a=f.scores[i],b=last?.scores[i]
    const rates=Object.fromEntries(['upgrades','harvested','remoteHarvest','returned','spent'].map(k=>[k,(a[k]-(b?.[k]||0))/t]))
    return {tick:f.tick,...metric(r,f,i),...rates}
  }))
}
function chart(){
  if(races.length!==2)return
  const canvas=$('plot'),w=canvas.clientWidth,h=canvas.clientHeight
  if(!w)return
  const dpr=Math.min(2,window.devicePixelRatio||1)
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
  }
  const g=canvas.getContext('2d'),key=$('metric').value
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h)
  const series=races.map(r=>r.chart[side])
  const max=key==='empty'?100:Math.ceil(Math.max(1,...series.flat().map(d=>d[key]??0))*1.05)
  const x=t=>57+(w-78)*t/study.limit,y=n=>h-25-(h-36)*n/max
  g.font='11px monospace'
  g.fillStyle='#a4bbc6';g.textAlign='right';g.strokeStyle='#345060'
  for(const v of [0,max/2,max]){
    g.fillText(fmt(v),49,y(v)+3)
    g.beginPath();g.moveTo(57,y(v));g.lineTo(w-21,y(v));g.stroke()
  }
  g.textAlign='center'
  for(let t=0;t<=study.limit;t+=w<540?10000:5000)g.fillText(t?t/1000+'k':'0',x(t),h-6)
  series.forEach((values,i)=>{
    g.lineWidth=2;g.strokeStyle=accent[i];g.beginPath()
    let next=false
    for(const d of values){
      if(d[key]==null){next=false;continue}
      if(next)g.lineTo(x(d.tick),y(d[key]))
      else g.moveTo(x(d.tick),y(d[key]))
      next=true
    }
    g.stroke()
  })
  g.fillStyle='#efffff';g.fillRect(x(cursor)-.7,8,1.4,h-33)
  $('tip').textContent=series.map((line,j)=>{
    const d=line.findLast(o=>o.tick<=cursor)
    return labels[j]+(d?' T'+fmt(d.tick)+' · '+fmt(d[key]):' 尚未取樣')
  }).join('　')
}
function render(){
  if(races.length!==2)return
  $('slider').value=cursor
  $('clock').textContent='T '+fmt(cursor)
  $('trendTitle').textContent=sides[side]+' · '+$('metric').selectedOptions[0].textContent
  const zoom=selectedView().room>=0
  const trace=selectedView().kind==='mine'&&$('layer').value!=='heat'
  $('pickupNote').hidden=!trace
  $('hint').textContent=$('layer').value==='heat'?'前 500 tick 的車輛樣本，藍色稀疏、紅色密集':zoom?'點地圖縮回九房全圖':'點房間放大或縮回'
  for(const b of document.querySelectorAll('.jumpbar [data-t]'))b.classList.toggle('active',+b.dataset.t===cursor)
  races.forEach((r,j)=>{
    const f=r.frames.findLast(f=>f.tick<=cursor)||r.frames[0]
    const tag=[f.tick,side,$('view').value,$('layer').value].join('/')
    if(r.tag===tag)return
    r.tag=tag;draw(r,f)
    pickupOverlay(r,f,selectedView(),trace)
    const s=f.scores[side],m=metric(r,f,side),el=r.el
    const e=r.meta.summary[side]
    el.querySelector('h2').textContent=labels[j]+' · '+sides[side]+' RCL '+s.rcl
    el.querySelector('h2').className=j?'new':'old'
    el.querySelector('.spread span').textContent='T '+fmt(f.tick)+(f.tick===r.end?' 終局':'')
    const level=[0,0,200,45200,180200,585200]
    const ratio=Math.min(1,(level[s.rcl]+s.progress)/585200)
    el.querySelector('.progress div').style.width=(ratio*100)+'%'
    el.querySelector('.progress').title='到 RCL 5 的總進度 '+fmt(ratio*100)+'%'
    const rows=[['主礦積貨',m.pile],['外房地面',m.outside],['外礦總回運',s.returned],['孵化池',m.pool],['升級工 WORK',s.work],['區內空手 %',m.empty],
      ['累計孵化費',s.spent],['累計升級點',s.upgrades]]
    const goal=e.rcl5&&cursor>=e.rcl5?'T'+fmt(e.rcl5)+' 首達 RCL 5':'距 RCL 5 還差 '+fmt(585200-level[s.rcl]-s.progress)+' 點'
    el.querySelector('.live').innerHTML='<div>'+rows.map(([k,n])=>'<p>'+k+'<b>'+fmt(n)+'</b></p>').join('')+'</div><small>'+goal+'</small>'
  })
  chart()
}
function setupSide(){
  for(const b of $('seat').children)b.setAttribute('aria-pressed',String(+b.dataset.side===side))
  if(races.length!==2)return
  const r=races[0],p=r.players[side]
  const old=selectedView()
  views=[{room:-1,label:'九房全圖'}]
  r.rooms.forEach((name,j)=>{
    const i=r.players.findIndex(x=>x.room===j),k=r.players.findIndex(x=>x.target===j)
    views.push({room:j,label:name+(i>=0?' · '+sides[i]+'主房':k>=0?' · '+sides[k]+'外礦':'')})
  })
  for(const [kind,xy,label] of [['spawn',p.spawn,'基地近景'],['controller',r.controllers[p.room],'升級區']])
    views.push({room:p.room,kind,x:xy[0],y:xy[1],side,label:sides[side]+label})
  for(const j of [p.room,p.target])r.coords[j].forEach(([x,y],idx)=>views.push({room:j,x,y,idx,side,kind:'mine',label:r.rooms[j]+' 礦點 '+(idx+1)}))
  const keep=old.kind?+($('view').value||0):old.room<0?0:r.players.some(p=>p.room===old.room)?p.room+1:old.room+1
  $('view').replaceChildren(...views.map((v,i)=>new Option(v.label,i)))
  $('view').value=views[keep]?keep:0
  const select=$('event')
  select.replaceChildren(new Option('更多事件',''))
  const marks={rcl3:'升到 RCL 3',rcl4:'升到 RCL 4',rcl5:'升到 RCL 5',reserved:'首次預約',firstReturn:'首次回運'}
  races.forEach((match,j)=>{
    const m=match.players[side].milestones
    for(const [k,label] of Object.entries(marks).filter(([k])=>m[k]).sort(([a],[b])=>m[a]-m[b]))
      select.add(new Option(labels[j]+' '+label+' · T'+fmt(m[k]),m[k]))
  })
  for(const k of [3,4]){
    const ts=scores().map(s=>s['rcl'+k]).filter(Boolean)
    const button=$('start'+k)
    button.disabled=!ts.length
    button.textContent=(new Set(ts).size>1?'首':'')+'升 RCL '+k
    button.dataset.t=ts.length?Math.min(...ts):1
  }
  end=Math.max(...races.map(r=>r.end))
  $('finish').dataset.t=end
  $('slider').max=end
  $('phase').textContent=scores().map((d,j)=>labels[j]+' '+showTime(d)).join('　')
  if(trial)pilotTotals()
  else table()
  detail();stages();render()
}
function pause(){
  play=false;cancelAnimationFrame(raf);$('play').textContent='▶ 播放'
}
function updateLink(){
  const id=+$('view').value
  history.replaceState(null,'','#'+[seed,side,cursor,...(id?[id]:[])].join('/'))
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
  if(cursor===end){pause();updateLink()}
  else raf=requestAnimationFrame(animate)
}
function jump(t){pause();seek(t);updateLink()}
function step(d){
  const t=d>0?ticks.find(t=>t>cursor):ticks.findLast(t=>t<cursor)
  if(t)jump(t)
}
async function openRace(id,i,t,anchor=null,focus=null){
  function focusView(){
    if(focus==null||!views[focus])return
    $('view').value=focus
    if(focus>0){
      $('layer').value='all'
      requestAnimationFrame(()=>$('picker').scrollIntoView({block:'start'}))
    }
  }
  pause()
  if(seed===id&&races.length===2){
    side=i;setupSide();focusView();jump(t);return
  }
  const n=++serial
  request?.abort();request=new AbortController()
  seed=id;side=i;cursor=t
  if(!trial)$('seed').value=id
  $('note').textContent='正在讀取 '+id+' 兩場回放…'
  $('viewer').inert=true
  $('maps').replaceChildren()
  $('phase').textContent=''
  races=[]
  try{
    const loaded=await Promise.all(keys.map(async v=>{
      const meta=data[id][v],res=await fetch(meta.path,{signal:request.signal})
      if(!res.ok)throw Error('回放 '+res.status)
      const stream=res.body.pipeThrough(new DecompressionStream('gzip'))
      const race=await new Response(stream).json()
      if(trial&&v==='v14b'&&race.version===v){
        race.variant=v
        race.frames=race.frames.filter(f=>f.tick<=study.limit)
        race.end=study.limit
        for(const p of race.players)delete p.milestones.rcl5
      }
      if(race.frames.at(-1).tick!==meta.end||String(race.seed)!==String(id)||race.variant!==v)throw Error('場次不符')
      race.meta=meta
      return race
    }))
    if(n!==serial)return
    races=loaded
    ticks=[...new Set(races.flatMap(r=>r.frames.map(f=>f.tick)))].sort((a,b)=>a-b)
    races.forEach(mount);setupSide();focusView();seek(t)
    $('viewer').inert=false
    $('note').textContent=''
    if(anchor)requestAnimationFrame(()=>$(''+anchor).scrollIntoView({block:'start'}))
    else updateLink()
  }catch(e){
    if(n!==serial)return
    $('note').textContent='讀取失敗。'+e.message+'　'
    const button=document.createElement('button')
    button.textContent='重試';button.onclick=()=>openRace(id,i,t,anchor,focus)
    $('note').append(button)
  }
}
function hash(){
  const [key,i,t,focus]=location.hash.slice(1).split('/')
  const anchor=['report','method','search','analysis','stage'].includes(key)?key:null
  const id=study.seeds.find(s=>String(s)===key)??study.seeds[0]
  openRace(id,+i===1?1:0,Number.isFinite(+t)&&+t>0?+t:trial?15000:20000,anchor,Number.isInteger(+focus)?+focus:0)
}
$('seed').onchange=e=>openRace(+e.target.value,side,cursor)
$('seat').onclick=e=>{const i=e.target.dataset.side;if(seed&&i!=null)openRace(seed,+i,cursor)}
$('view').onchange=()=>{render();updateLink()}
$('layer').onchange=render
$('metric').onchange=render
$('window').onchange=detail
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1)
$('play').onclick=()=>{
  if(play){pause();updateLink();return}
  if(cursor===end)seek(1)
  carry=0;play=true;stamp=performance.now();$('play').textContent='Ⅱ 暫停'
  raf=requestAnimationFrame(animate)
}
$('plot').onclick=e=>jump((e.offsetX-57)*study.limit/($('plot').clientWidth-78))
$('slider').oninput=e=>jump(+e.target.value)
$('link').onclick=async()=>{
  updateLink()
  try{await navigator.clipboard.writeText(location.href);$('link').textContent='已複製'}
  catch{$('link').textContent='請複製網址列'}
  setTimeout(()=>$('link').textContent='複製連結',1800)
}
$('event').onchange=e=>{if(e.target.value)jump(+e.target.value);e.target.value=''}
$('viewer').onclick=e=>{
  const b=e.target.closest('[data-t]')
  if(!b)return
  jump(+b.dataset.t)
  if(b.closest('#stage'))$('picker').scrollIntoView()
}
$('scores').onclick=e=>{
  const b=e.target.closest('[data-pick]')
  if(!b)return
  const [id,i]=b.dataset.pick.split('/')
  openRace(+id,+i,cursor)
  $('picker').scrollIntoView()
}
$('filter').onchange=$('order').onchange=()=>{if(points&&!trial)table()}
$('missed').onclick=()=>{
  $('filter').value='any'
  table();$('report').scrollIntoView()
}
window.addEventListener('resize',chart)
window.addEventListener('hashchange',()=>{if(points&&/^#\d+/.test(location.hash))hash()})
function pilotTotals(){
  const vals=scores()
  $('overall').innerHTML=vals.map((s,j)=>{
    const a=s.window
    return '<article class="lab-panel '+classes[j]+'"><div class="headline"><h2>'+labels[j]+'</h2>'+
      '<b>'+fmt(a.upgrade)+'</b><span>升級點 / tick</span></div>'+
      '<small>主礦積貨 '+fmt(a.mineGround)+' · 最長停頓 '+fmt(a.longestGap)+' tick · 孵化支出 '+fmt(a.spawn)+' / tick</small></article>'
  }).join('')
  $('phase').textContent=sides[side]+' · 計分 T13,000–18,000'
}
function setupPilot(){
  const s=study.shortlist
  if(!s.ranking.some(o=>o.variant===trial))throw Error('查無短測組合')
  keys=['v14b',trial]
  labels=['V14b',trial.toUpperCase()+' 組']
  study={...study,seeds:[s.seed],limit:s.end}
  data={[s.seed]:data}
  document.title='V16 短測 · V14b 與 '+labels[1]+' · Screeps Lab'
  $('round').textContent='V16　/　906579　/　短測選拔'
  document.querySelector('h1').textContent='換一套調度規則，能少堆多少能源？'
  document.querySelector('.hero p').textContent='固定舊圖，兩邊到 RCL 4 才開始改變。只看 T13,000–18,000 選拔成績。這場不列入盲測。'
  $('report').style.display='none'
  const link=document.querySelector('a[href="#report"]')
  link.href='./';link.textContent='回盲測'
  $('missed').outerHTML='<a class="lab-action" href="./">十圖盲測 →</a>'
  $('window').replaceChildren(new Option('短測計分區間','window'))
  $('metric').querySelector('option[value="work"]').remove()
  $('metric').value='pile'
  $('opening').textContent='T18,000 結束短測。四組升到 RCL 4 前的分段統計均與同側 V14b 一致。下列達標條件適用於十圖盲測。'
  const cue=document.querySelector('[data-t="20000"]')
  cue.dataset.t=s.start;cue.textContent='開始計分'
  const pick=document.createElement('select')
  pick.setAttribute('aria-label','與 V14b 比較的候選')
  for(const d of s.ranking)pick.add(new Option('V14b 對 '+d.variant.toUpperCase()+' 組',d.variant))
  pick.value=trial
  pick.onchange=()=>location.assign('./?short='+pick.value+'#'+[seed,side,cursor].join('/'))
  $('seed').parentElement.replaceWith(pick)
  $('tagA').textContent='━ '+labels[0];$('tagB').textContent='━ '+labels[1]
  points=[]
  search();hash()
}
async function init(){
  [study,data]=await Promise.all(['study.json',trial?'short.json':'manifest.json'].map(async file=>{
    const res=await fetch(file,{cache:'no-cache'})
    if(!res.ok)throw Error(file+' '+res.status)
    return res.json()
  }))
  if(!study.seeds.length){
    if(!trial)location.replace('./?short='+study.variants[0]+'#906579/0/15000')
    else{
      setupPilot()
      $('round').textContent+='　/　十圖盲測進行中'
      document.querySelector('.hero a').remove()
      document.querySelector('a[href="./"][aria-current]').outerHTML='<a aria-current="page" href="#picker">V16 回放</a>'
      document.querySelector('a[href="./"]:not([aria-current])')?.remove()
    }
    return
  }
  $('detour').hidden=!!trial||!study.seeds.includes(475631)
  if(trial){setupPilot();return}
  keys=study.variants
  if(keys.length!==2||study.shortlist.ranking.some(r=>!/^[a-z0-9_-]+$/i.test(r.variant)))throw Error('候選組無效')
  labels=keys.map(v=>v.toUpperCase()+' 組')
  $('tagA').textContent='━ '+labels[0];$('tagB').textContent='━ '+labels[1]
  points=study.seeds.flatMap(id=>[0,1].map(i=>{
    const both=scores(id,i)
    return {seed:id,side:i,both,n:count(both.map(meet)),maxGap:Math.max(...both.map(s=>s.missing)),time:Math.min(...both.map(s=>s.rcl5??Infinity))}
  }))
  for(const id of study.seeds)$('seed').add(new Option(id,id))
  $('seed').disabled=false
  $('missed').disabled=false
  overall();search();table();hash()
}
init().catch(e=>{$('note').textContent='讀取盲測資料失敗。'+e.message})
