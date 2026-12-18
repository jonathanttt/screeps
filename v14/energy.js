'use strict'
// This follow-up reuses the paired player, but has its own manifest and URLs.
const linesMode=new URLSearchParams(location.search).get('lines')==='1'

function followUp(data){
  document.title='礦線分配對照 · Screeps Lab'
  $('title').textContent='哪條礦線該多派車？'
  document.querySelector('.hero p').textContent='同圖、同起點。RCL 3 起，空車優先考慮積貨超過 300 的礦線。兩張圖都已看過，結果不併入盲測。'
  $('blindTotals').hidden=true
  document.querySelector('.segmented').hidden=true
  document.querySelector('nav [aria-current]').removeAttribute('aria-current')
  $('lineLink').setAttribute('aria-current','page')
  $('lineStudy').hidden=false
  document.querySelector('#telemetry summary').firstChild.textContent='依積貨選礦 · 物流快照 '
  document.querySelector('#report h2').textContent='依積貨選礦 · 物流結算'
  const mapped={}
  for(const [seed,g] of Object.entries(data))mapped[seed]={v13range:g.original,v14:g.candidate}
  return mapped
}

function describeLines(){
  const e=group(),rows=[]
  for(const [i,side] of sides.entries()){
    const a=e.v13range.at25[i],b=e.v14.at25[i]
    const delay=a.rcl5&&b.rcl5?b.rcl5-a.rcl5:null
    const cells=[
      x=>fmt(Math.round(x.backlog)),
      x=>percent(x.dryTicks,x.stationTicks),
      x=>fmt(x.upgrades),
      x=>fmt(x.spawnAndExtensions),
      x=>fmt(x.spent),
      x=>fmt(x.reserveTicks),
    ]
    rows.push('<tr><th class="'+sideClass[i]+'">'+side+'</th>'+
      cells.map(fn=>'<td>'+fn(a)+' <span>→</span> '+fn(b)+'</td>').join('')+
      '<td class="'+(delay!==null&&delay<0?'west':'')+'">'+(delay===null?'逾時':sign(delay))+'</td></tr>')
  }
  $('lineTable').innerHTML=rows.join('')
  $('lineCaption').textContent='地圖 '+currentSeed+'　原調度 → 依積貨選礦'
}

function localStock(r,f,i){
  const home=r.players[i].room
  return f.rooms[home].piles.reduce((n,[x,y,k])=>n+
    (r.coords[home].some(([a,b])=>Math.max(Math.abs(x-a),Math.abs(y-b))<=1)?k:0),0)
}

function resources(r,f){
  return '<table class="energy"><thead><tr><th scope="col">能源</th><th scope="col">累計採量</th><th scope="col">孵化池</th><th scope="col">隨身</th><th scope="col">主礦積貨</th></tr></thead><tbody>'+
    f.scores.map((s,i)=>'<tr class="'+sideClass[i]+'"><th scope="row">'+sides[i]+'</th>'+
      [s.harvested,s.bank+s.stored,s.carried,localStock(r,f,i)].map(n=>'<td>'+fmt(n)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
}
