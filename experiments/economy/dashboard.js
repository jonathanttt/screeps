// Runs inside the existing V9 player. Only aggregated, measured data are ranked.
const notes={
 open:'各隊依 V9 路程評分，從兩個鄰房與中央挑一個。全場固定選礦。',
 center:'兩隊都固定採中央兩礦，遇到敵方預約就撤回，待有機會再進場。',
 rush:'優先建擴充，七座前延後鋪路。提早補預約者，爭取連續持有中央。',
 avoid:'先偵察中央。看到對手或敵方預約，就把隊伍撤回，改採評分最佳的鄰房。',
 split:'同時採中央和鄰房各一礦，只預約中央。中央失守時，邊房仍維持供應。',
 dynamic:'先採中央。若回運偏低、升級工缺能且有對手，連續兩個觀察窗後轉場。敵方預約可立即觸發。'
}
const mean=r=>completion(r).every(Boolean)?completion(r).reduce((x,y)=>x+y)/2:Infinity
const base=runs.find(r=>r.mode==='open')
const isPreview=!!window.ECO.preview
const ranked=runs.slice().sort((a,b)=>mean(a)-mean(b))
const delta=n=>!Number.isFinite(n)?'—':n===0?'同時':(n>0?'晚 ':'早 ')+fmt(Math.abs(n))
const atSide=(r,i)=>r.players[i].targets||[r.players[i].target]
function policy(r){
  $('policy').hidden=false
  $('seed').value=idOf(r)
  for(const b of $('modes').children)b.setAttribute('aria-pressed',b.dataset.id===idOf(r))
  $('modeNote').textContent=notes[r.mode]
}
function table(){
  $('summary').hidden=false
  $('modes').replaceChildren(...runs.map(r=>{
    const b=by('button',rule(r))
    b.dataset.mode=r.mode
    b.dataset.id=idOf(r)
    b.type='button'
    return b
  }))
  $('record').textContent=isPreview?'各場獨立運算中。達標前顯示最新進度，僅兩側達標後才列入排名。':
    '以西北、東南首次達到 RCL 5 的平均 tick 排序，越少越快。粗體為兩側平均，差距以 V9 自由為基準。'
  const list=$('results')
  list.replaceChildren(...ranked.map((r,k)=>{
    const tr=by('tr'),name=by('td')
    tr.dataset.id=idOf(r)
    const rank=Number.isFinite(mean(r))?ranked.findIndex(q=>mean(q)===mean(r))+1:'·'
    name.append(by('span',String(rank),'rank'),button(rule(r),()=>request(r,null,true)))
    tr.append(name)
    completion(r).forEach((t,i)=>{
      const c=by('td',null,sides[i])
      if(t)c.append(button(fmt(t),()=>request(r,t,true)))
      else c.textContent=isPreview?'RCL '+r.players[i].stats.rcl:'未達標'
      tr.append(c)
    })
    const avg=mean(r)
    const metric=by('td')
    metric.append(by('b',isFinite(avg)?fmt(avg):isPreview?'T'+fmt(r.end):'—'))
    const d=avg-mean(base)
    const cell=by('td',r===base?'基準':delta(d),isFinite(d)&&d!==0?(d<0?'faster':'slower'):'')
    tr.append(metric,cell);return tr
  }))
  const best=ranked[0]
  $('hero').textContent=isPreview?'進行中 · '+runs.filter(r=>Number.isFinite(mean(r))).length+' / '+runs.length+' 場雙方達標':
    Number.isFinite(mean(best))?ranked.filter(r=>mean(r)===mean(best)).map(rule).join('、')+' 最快 · 平均 '+fmt(mean(best))+' tick':'未有雙方達標場次'
  const common=window.ECO.horizon
  $('checkpoint').textContent='同一時點 · T'+fmt(common)
  $('lateTitle').textContent=common===50000?'達標後的經濟表現':'共同進度比較'
  const checkpointRows=runs.slice().sort((a,b)=>b.sum.upgrades-a.sum.upgrades)
  const max=checkpointRows[0].sum.upgrades||1
  $('checkpointRows').replaceChildren(...checkpointRows.map(r=>{
    const row=by('tr'),name=by('td')
    name.append(button(rule(r),()=>request(r,common,true)))
    const up=by('td'),line=by('div',null,'economy-line')
    for(const [i,n] of r.sum.parts.entries()){
      const bar=by('i',null,sides[i])
      bar.style.width=(100*n/max)+'%'
      line.append(bar)
    }
    up.append(by('span',fmt(r.sum.upgrades)),line)
    row.append(name,up,by('td',fmt(r.sum.returned)),by('td',fmt(r.sum.window)))
    row.dataset.id=idOf(r)
    return row
  }))
  $('pace').textContent=common>=10000?'最後 10,000 tick':'本段'
  $('lateNote').textContent='兩家合計。色條分別是西北與東南貢獻的升級點。最後一欄為 T'+fmt(Math.max(0,common-10000)+1)+' 至 T'+fmt(common)+' 新增的升級點數。'
  $('modes').querySelectorAll('button').forEach(b=>b.onclick=()=>{
    const other=byID.get(b.dataset.id)
    if(other&&other!==run)request(other,frame?.tick)
  })
}
function compare(){
  $('comparison').hidden=false
  const r=base
  $('diffSummary').textContent='同一側相較 V9 自由選址，到 RCL 5 早或晚幾個 tick？'
  $('diffRows').replaceChildren(...runs.filter(row=>row!==r).map(row=>{
    const tr=by('tr'),name=by('td')
    tr.dataset.id=idOf(row)
    name.append(button(rule(row),()=>request(row,null,true)));tr.append(name)
    for(const i of [0,1]){
      const a=completion(r)[i],b=completion(row)[i],d=a&&b?b-a:NaN
      tr.append(by('td',delta(d),d<0?'faster':d>0?'slower':''))
    }
    return tr
  }))
}
function economyOre(){
  const scores=frame.scores
  for(const stamp of document.querySelectorAll('.stamp'))stamp.textContent='T'+fmt(frame.tick)
  const labels=[]
  document.querySelectorAll('.ore>div').forEach((el,i)=>{
    const room=scores[i].decision?.room||run.rooms[run.players[i].target]
    const byRoom=scores[i].byRoom
    const center=byRoom.W2N2||0
    const edge=scores[i].remoteHarvest-center
    labels.push(team[i]+' '+(run.mode==='split'?'中央＋鄰房':room))
    el.querySelector('h3').textContent=labels[i]
    bars(el,center,edge)
    el.querySelectorAll('i').forEach((e,j)=>{e.style.background=j?'#e6b857':'#ac9af0'})
    el.querySelector('p').replaceChildren(by('span','中央 '+fmt(center)),by('span','鄰房 '+fmt(edge)))
  })
  $('scenario').textContent=rule(run)+' · '+run.seed
  $('match').textContent=labels.join('　／　')
  for(const b of boards)if(b.owner<0){
    const owners=run.players.flatMap((p,i)=>{
      const current=scores[i].decision?.room||run.rooms[p.target]
      const hit=run.mode==='split'?atSide(run,i).includes(b.j):current===run.rooms[b.j]
      return hit?[team[i]]:[]
    })
    b.goal=owners.length===2?'共同目標':owners.length?owners[0]+'遠礦':''
  }
  $('freight').replaceChildren(...scores.map((s,i)=>{
    const el=by('div',null,sides[i]),t=s.decision?.switchTick
    el.append(by('strong',team[i]+(t?' · T'+fmt(t)+' 轉場':'')),by('span','採得 '+fmt(s.remoteHarvest)),by('span','運回 '+fmt(s.returned)),by('span',fmt(s.trips)+' 趟'))
    return el
  }))
  $('contact').textContent='紫色為中央、金色為鄰房。運回量只計工人進入主房時淨帶回的能源。'
}
let generation=0
async function request(record,tick,scroll=false){
  if(!record)return
  const n=++generation
  pause()
  if(scroll)document.querySelector('.intro').scrollIntoView({block:'start'})
  policy(record)
  if(run&&idOf(record)===idOf(run)&&frame){
    pending=null
    $('loading').hidden=$('retry').hidden=true
    $('content').hidden=false
    choose(run,tick)
    return
  }
  pending=record
  $('content').hidden=true;$('retry').hidden=true;$('loading').hidden=false
  $('loading').textContent='讀取 '+rule(record)+' 回放…'
  try{
    const binary=atob(window.ECO.gzip[record.id])
    const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0))
    const obj=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
    if(n!==generation)return
    if(obj.id!==record.id||!obj.frames?.length)throw Error('Data mismatch')
    pending=null
    choose(obj,tick)
  }catch(e){
    if(n!==generation)return
    pending=null;run=frame=undefined
    $('loading').hidden=false
    $('loading').textContent='無法解壓回放，請用新版 Edge 或 Chrome 開啟。'
    $('retry').hidden=false;$('retry').onclick=()=>request(record,tick,scroll)
    console.error(e)
  }
}
