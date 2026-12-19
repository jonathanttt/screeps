'use strict'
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
const meet=s=>s.rcl5!=null&&s.rcl5<study.limit
const count=items=>items.filter(Boolean).length
const near=([x,y],[a,b],d)=>Math.max(Math.abs(x-a),Math.abs(y-b))<=d
const jumpKey=(id,i)=>id+'/'+i
let data,study,points,seed,side=0,races=[],views=[],ticks=[],cursor=1,end=30000
let play=false,stamp,raf,carry,serial=0,request
const selectedView=()=>views[+$('view').value]||{room:-1}
const scores=(id=seed,i=side)=>keys.map(v=>data[id][v].summary[i])
const showTime=s=>s.rcl5?'T'+fmt(s.rcl5):'差 '+fmt(s.missing)+' 點'

const {keys,labels,showLogistics}=globalThis.retestConfig||{keys:['c','v17'],labels:['V16 C','V17']}
const outcomes={
  rescued:['救回','僅 '+labels[1]+' 達標'],
  regressed:['退步','僅 '+labels[0]+' 達標'],
  kept:['守住','兩版皆達標'],
  missed:['皆未達標','兩版都逾時']
}
const result=([a,b])=>meet(a)?(meet(b)?'kept':'regressed'):(meet(b)?'rescued':'missed')
const gain34=([a,b])=>Number.isFinite(a.duration34)&&Number.isFinite(b.duration34)?a.duration34-b.duration34:null
const signed=n=>(n>0?'+':'')+fmt(n)
const mean=xs=>xs.length?sum(xs)/xs.length:null
let seeds=[]

function overall(){
  const complete=seeds.length===study.planned
  $('round').textContent=labels.join(' × ')+'　/　舊圖配對重測 '+seeds.length+' / '+study.planned+' 張'+(complete?'':' · 進行中')+'　/　目標 T'+fmt(study.limit)+' 前升到 RCL 5'
  $('target').textContent+=' 起點目標為 '+study.stable.seats+' 處達標，地圖目標為 '+study.stable.mapsBoth+' 張圖兩家皆達標。'
  if(!seeds.length)return
  $('overall').innerHTML=keys.map((v,j)=>{
    const list=points.map(p=>p.both[j])
    const passes=list.filter(meet).length
    const maps=seeds.filter(id=>data[id][v].summary.every(meet)).length
    const inclusive=list.filter(s=>s.rcl5!=null&&s.rcl5<=study.limit).length
    if(complete){
      const seatGoal=passes>=study.stable.seats,mapGoal=maps>=study.stable.mapsBoth
      const status=seatGoal===mapGoal?(seatGoal?'兩項皆達成':'兩項皆未達成'):(seatGoal?'只達成起點目標':'只達成地圖目標')
      $('target').textContent+=' '+labels[j]+' '+status+'。'
    }
    return '<article class="lab-panel '+classes[j]+'"><h2>'+labels[j]+'</h2><strong>'+fmt(100*passes/list.length)+'%</strong>'+
      '<span>'+passes+' / '+list.length+' 個起點達標</span>'+
      '<small>兩家皆達標 '+maps+' / '+seeds.length+' 張 <span>含 T'+fmt(study.limit)+' 共 '+inclusive+' 處</span></small></article>'
  }).join('')
  const counts=Object.fromEntries(Object.keys(outcomes).map(k=>[k,points.filter(p=>p.result===k).length]))
  const oldMiss=counts.rescued+counts.missed
  $('filter').add(new Option(labels[0]+' 未達標 · '+oldMiss,'oldMiss'))
  $('outcomes').innerHTML=Object.entries(outcomes).map(([k,[name,desc]])=>{
    $('filter').add(new Option(name+' · '+counts[k],k))
    return '<button data-filter="'+k+'" class="'+k+'"><b>'+name+' '+counts[k]+'</b><span>'+desc+'</span></button>'
  }).join('')
  const saved=points.find(p=>p.result==='rescued')
  const cases=$('cases')
  const link=(hash,label)=>{
    const el=document.createElement('a')
    el.href=hash
    el.textContent=label
    cases.append(el)
  }
  if(saved)link('#'+jumpKey(saved.seed,saved.side)+'/'+saved.both[1].rcl5+(saved.side?'/9':'/1'),'看救回的起點 · '+saved.seed+' '+sides[saved.side]+' ↗')
  if(seeds.includes(475631))link('#475631/0/25000/14','看隔牆取貨 · 475631 西北 ↗')
  if(oldMiss){
    link('#report','原本逾時的 '+oldMiss+' 個起點 ↓')
    cases.lastChild.onclick=()=>{$('filter').value='oldMiss';table()}
  }
  const delta=counts.rescued-counts.regressed
  const same=points.filter(p=>p.both[0].rcl3!=null&&p.both[0].rcl3===p.both[1].rcl3).length
  const faster=points.filter(p=>p.gain34>0).length
  const n=points.filter(p=>p.gain34!=null).length
  $('paired').textContent=labels[0]+' 原有 '+oldMiss+' 個起點未達標，'+labels[1]+' 救回 '+counts.rescued+' 個。達標起點淨變化 '+signed(delta)+' 個。'+same+' / '+points.length+' 處同時升到 RCL 3，'+
    (n?faster+' / '+n+' 處由 '+labels[1]+' 更快走完 RCL 3 → 4。':'尚無兩版都走完 RCL 3 → 4 的起點。')
  const metrics=[
    ['階段耗時（tick）',s=>s.duration34],['每 tick 升級點',s=>s.from3?.upgrade],
    ['主礦口積貨',s=>s.from3?.mineGround],['基地旁車數',s=>s.from3?.spawnCars],
    ['升級區空手率 %',s=>s.from3?.emptyPct],['每 tick 孵化費',s=>s.from3?.spawn]
  ]
  $('aggregate').innerHTML=body(['指標',...labels,'起點數'],metrics.map(([title,value])=>{
    const pairs=points.map(p=>p.both.map(value)).filter(values=>values.every(Number.isFinite))
    return row(title,[...keys.map((v,i)=>fmt(mean(pairs.map(pair=>pair[i])))),pairs.length])
  }))
  $('summaryArea').hidden=$('picker').hidden=$('report').hidden=false
}
function table(){
  const filter=$('filter').value
  const list=points.filter(p=>filter==='all'||filter===p.result||(filter==='oldMiss'&&!meet(p.both[0])))
  const sort=$('order').value
  if(sort==='deficit')list.sort((a,b)=>b.both[1].missing-a.both[1].missing)
  if(sort==='faster'||sort==='slower'){
    const value=p=>p.gain34==null?Infinity:p.gain34*(sort==='faster'?-1:1)
    list.sort((a,b)=>value(a)-value(b))
  }
  $('matchCount').textContent=list.length+' / '+points.length+' 個起點'
  const compact=value=>'<span class="compact">'+value+'</span>'
  const rows=list.map(p=>{
    const button='<button data-pick="'+jumpKey(p.seed,p.side)+'" class="'+(p.side?'east':'west')+'">'+p.seed+' '+sides[p.side]+'</button>'
    const times=p.both.map(s=>'<span class="'+(meet(s)?'pass':'blocked')+'">'+showTime(s)+'</span>'+compact(fmt(s.duration34)))
    const kind='<span class="'+p.result+'">'+outcomes[p.result][0]+'</span>'+compact(signed(p.gain34))
    const active=p.seed===seed&&p.side===side?'active':''
    return row(button,[kind,...times,...p.both.map(s=>fmt(s.duration34)),signed(p.gain34)],active)
  })
  $('scores').innerHTML=rows.length?body(['地圖與起點','結果'+compact('省下 tick'),...labels.map(s=>s+' · 首達 5'+compact('3→4 耗時')),...labels.map(s=>s+' · 3→4 耗時'),'3→4 省下 tick'],rows):
    '<p>沒有符合篩選條件的起點。</p>'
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
  $('windowHint').textContent=(key==='from3'?'各自從升到 RCL 3 起算，至升到 RCL 4 或終局。':
    key==='from4'?'各自從升到 RCL 4 起算，至升到 RCL 5 或終局。':
    '從升到 RCL 4 後第一個 50 tick 整點起，階段不足一萬 tick 時略過。')+
    '基地旁指距 Spawn 兩格內，停頓只計完整 50 tick 區間。破折號表示沒有可用數據。'
}
function stages(){
  $('stageTitle').textContent=seed+' '+sides[side]+' · 分段耗時（tick）'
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
  const [a,b]=scores()
  const gain=gain34([a,b])
  const report=gain==null?'缺少完整的 RCL 3 → 4 耗時':gain===0?'RCL 3 → 4 耗時相同':
    labels[1]+' 的 RCL 3 → 4 比 '+labels[0]+' '+(gain>0?'快 ':'慢 ')+fmt(Math.abs(gain))+' tick'
  const times=scores().map((s,j)=>labels[j]+(s.rcl4?' 於 T'+fmt(s.rcl4)+' 升到 RCL 4':' 未升到 RCL 4'))
  $('stageNote').textContent=times.join('，')+'。'+report+'。'
  $('pace').innerHTML=scores().map((s,j)=>{
    const rate=s.from4?.upgrade
    const delta=Number.isFinite(rate)&&Number.isFinite(s.required)?signed(Math.round((rate-s.required)*100)/100):'—'
    return '<div><b class="'+classes[j]+'">'+labels[j]+'</b><span>每 tick 需 '+fmt(s.required)+' 點</span>'+
      '<span>實際 '+fmt(rate)+'</span><strong class="'+(meet(s)?'pass':'blocked')+'">'+delta+'</strong></div>'
  }).join('')
}
function metric(r,f,i){
  const p=r.players[i],room=f.rooms[p.room],s=f.scores[i]
  const workers=room.dots.filter(([role,x,y,n,id])=>role===3&&id===i&&near([x,y],r.controllers[p.room],3))
  const empty=count(workers.map(d=>d[3]===0))

  const cars=room.dots.filter(([role,x,y,n,id])=>(role===1||role===4)&&id===i).length
  const progress34=s.rcl<3?0:s.rcl>=4?100:100*s.progress/135000
  return {cars,progress34,outside:sum(f.rooms[p.target].piles.map(d=>d[2])),pile:sum(room.piles.filter(x=>r.coords[p.room].some(y=>near(x,y,1))).map(x=>x[2])),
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
    const rates=Object.fromEntries(['upgrades','harvested','returned','spent'].map(k=>[k,(a[k]-(b?.[k]||0))/t]))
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
  const max=(key==='empty'||key==='progress34')?100:Math.ceil(Math.max(1,...series.flat().map(d=>d[key]??0))*1.05)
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
    g.lineWidth=2;g.strokeStyle=accent[i];g.setLineDash(i?[7,3]:[]);g.beginPath()
    let next=false
    for(const d of values){
      if(d[key]==null){next=false;continue}
      if(next)g.lineTo(x(d.tick),y(d[key]))
      else g.moveTo(x(d.tick),y(d[key]))
      next=true
    }
    g.stroke()
  })
  g.setLineDash([])
  g.fillStyle='#efffff';g.fillRect(x(cursor)-.7,8,1.4,h-33)
  $('tip').textContent=series.map((line,j)=>{
    const d=line.findLast(o=>o.tick<=cursor)
    return labels[j]+(d?' T'+fmt(d.tick)+' · '+fmt(d[key]):' 尚未取樣')
  }).join('　')
}
function pickupStats(r,view){
  const reports=r.probes??=new Map()
  const key=[view.side,view.room,view.x,view.y].join('/')
  if(!reports.has(key)){
    const report=probePickup(r,view,pickupRoute)
    let note=''
    if(report){
      const {samples,meanStock,peak}=report
      note='RCL 4 後平均積貨 '+fmt(Math.round(meanStock))+'。'
      if(peak)note+=peak.n+' / '+samples+' 次取樣，最近的空車在 ('+peak.origin.join(', ')+')，'+
        (peak.steps==null?'房內無路可達。':'到取貨範圍需 '+peak.steps+' 步。')
    }
    reports.set(key,note)
  }
  const note=document.createElement('small')
  note.textContent=reports.get(key)
  r.el.querySelector('.pickup').append(note)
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
    if(trace)pickupStats(r,selectedView())
    const s=f.scores[side],m=metric(r,f,side),el=r.el
    const e=r.meta.summary[side]
    el.querySelector('h2').textContent=labels[j]+' · '+sides[side]+' RCL '+s.rcl
    el.querySelector('h2').className=j?'new':'old'
    el.querySelector('.spread span').textContent='T '+fmt(f.tick)+(f.tick===r.end?' 終局':'')
    const level=[0,0,200,45200,180200,585200]
    const toFive=globalThis.retestConfig?.showProgress5
    const progress=toFive?Math.min(100,(level[s.rcl]+s.progress)*100/level[5]):m.progress34
    el.querySelector('.progress div').style.width=progress+'%'
    el.querySelector('.snapshot').innerHTML='<span>'+(toFive?'RCL 1 → 5':'RCL 3 → 4')+' <b>'+fmt(progress)+'%</b></span>'+
      '<span>主礦積貨 <b>'+fmt(m.pile)+'</b></span><span>主房車數 <b>'+fmt(m.cars)+'</b></span>'
    const rows=[['升級工 WORK',s.work],['孵化池',m.pool],['區內空手 %',m.empty],['外房地面',m.outside],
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
    button.textContent=(new Set(ts).size>1?'最早':'')+'升 RCL '+k
    button.dataset.t=ts.length?Math.min(...ts):1
  }
  end=Math.max(...races.map(r=>r.end))
  $('finish').dataset.t=end
  $('slider').max=end
  const kind=result(scores())
  $('phase').innerHTML='<b class="'+kind+'">'+outcomes[kind][0]+'</b>　'+scores().map((d,j)=>labels[j]+' '+showTime(d)).join('　')
  table();detail();stages()
  if(showLogistics)showLogistics({races,side,seed,views,sides,fmt,labels,body,row,openRace})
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
  pause()
  const n=++serial
  if(seed!==id||races.length!==2){
    request?.abort()
    request=new AbortController()
    seed=id;side=i;cursor=t
    $('seed').value=id
    $('note').textContent='正在讀取 '+id+' 兩場回放…'
    $('viewer').inert=true
    $('maps').replaceChildren()
    $('phase').textContent=''
    races=[]
    try{
      const loaded=await Promise.all(keys.map(async v=>{
        const meta=data[id][v]
        const res=await fetch(meta.path,{signal:request.signal})
        if(!res.ok)throw Error('回放 '+res.status)
        const stream=res.body.pipeThrough(new DecompressionStream('gzip'))
        const race=await new Response(stream).json()
        if(race.frames.at(-1).tick!==meta.end||String(race.seed)!==String(id)||race.variant!==v)throw Error('場次不符')
        race.meta=meta
        return race
      }))
      if(n!==serial)return
      races=loaded
      ticks=[...new Set(races.flatMap(r=>r.frames.map(f=>f.tick)))].sort((a,b)=>a-b)
      races.forEach(mount)
    }catch(e){
      if(n!==serial)return
      races=[]
      $('viewer').hidden=true
      $('note').textContent='讀取失敗。'+e.message+'　'
      const button=document.createElement('button')
      button.textContent='重試';button.onclick=()=>openRace(id,i,t,anchor,focus)
      $('note').append(button)
      return
    }
  }
  side=i
  $('viewer').hidden=$('viewer').inert=false
  $('note').textContent=''
  setupSide()
  if(focus!=null){
    $('view').value=views[focus]?focus:0
    $('layer').value='all'
  }
  seek(t)
  if(!anchor)updateLink()
  if(anchor||focus>0)requestAnimationFrame(()=>$(anchor||'picker').scrollIntoView({block:'start'}))
}
function hash(){
  const [key,i,t,focus]=location.hash.slice(1).split('/')
  const anchor=['report','method','picker','analysis','stage','changes'].includes(key)&&$(key)?key:null
  const id=seeds.find(s=>String(s)===key)??seeds[0]
  openRace(id,+i===1?1:0,Number.isFinite(+t)&&+t>0?+t:10000,anchor,Number.isInteger(+focus)?+focus:0)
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
$('filter').onchange=$('order').onchange=table
$('outcomes').onclick=e=>{
  const button=e.target.closest('[data-filter]')
  if(!button)return
  $('filter').value=button.dataset.filter
  table();$('report').scrollIntoView()
}
window.addEventListener('resize',chart)
window.addEventListener('hashchange',()=>{if(seeds.length&&/^#\d+/.test(location.hash))hash()})
async function init(){
  [study,data]=await Promise.all(['study.json','manifest.json'].map(async file=>{
    const res=await fetch(file+location.search,{cache:'no-cache'})
    if(!res.ok)throw Error(file+' '+res.status)
    return res.json()
  }))
  if(study.variants.join()!==keys.join())throw Error('版本不符')
  // A partial export may have only the baseline for some of the planned seeds.
  seeds=study.seeds.map(Number).filter(id=>{
    const pair=data[id]
    if(!keys.every(v=>pair?.[v]?.path&&pair[v].summary?.length===2&&pair[v].summary.every(Boolean)))return false
    if(pair[keys[0]].worldHash!==pair[keys[1]].worldHash)throw Error(id+' 地圖不符')
    return true
  })
  points=seeds.flatMap(id=>[0,1].map(i=>{
    const both=scores(id,i)
    return {seed:id,side:i,both,result:result(both),gain34:gain34(both)}
  }))
  overall()
  if(!seeds.length){
    $('note').textContent='重測進行中，目前還沒有完整的配對回放。'
    return
  }
  for(const id of seeds)$('seed').add(new Option(id,id))
  table();hash()
}
init().catch(e=>{$('note').textContent='讀取配對資料失敗。'+e.message})
