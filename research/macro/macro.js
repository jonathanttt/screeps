'use strict'
const byId = id => document.getElementById(id)
const num = (v, digits = 0) => v.toLocaleString('en-US', {maximumFractionDigits: digits})
const signed = (v, digits = 0) => (v > 0 ? '+' : '') + num(v, digits)
const color = v => v < 0 ? '#ff856d' : '#58e6d0'
const rows = [
  ['總分','score'], ['升級投入','upgrade'], ['流動能源','cash'], ['單位折算','power'], ['建築折算','built'],
  ['主房採集','local'], ['外房採集','external'], ['外礦交貨','delivered'], ['孵化總費','spawn'],
  ['軍事孵化','army'], ['其他孵化','civil'], ['戰鬥死亡','losses']
]

function setup({series, stages, maps}) {
  let side = 2, index = 4
  const buttons = document.querySelectorAll('[data-side]')
  byId('series').innerHTML = series.map(v => '<tr><td><a href="../../'+v.version+'/">V21.'+
    v.version.slice(-1).toUpperCase()+'</a></td><td>'+num(v.mean)+'</td><td>'+v.v10Wins+'/10</td><td>'+
    v.counterWins+'/10</td><td>'+v.dual+'/10</td></tr>').join('')
  for (const button of buttons) button.onclick = () => { side = Number(button.dataset.side); render() }
  stages.forEach(({tick}, i) => {
    const b = document.createElement('button')
    b.textContent = tick === 1 ? 'T1' : tick / 1000 + 'k'
    b.setAttribute('aria-label', 'T' + tick)
    b.onclick = () => { index = i; render() }
    byId('ticks').append(b)
  })
  function plot() {
    const values = stages.map(s => s.players[0].score - s.players[side].score)
    const svg = byId('plot'), w = svg.clientWidth, h = w < 600 ? 176 : 210
    // The time axis uses real tick intervals. The buttons below select observations.
    const x = i => 14 + (w - 28) * stages[i].tick / 20000
    const y = v => 21 + (17500 - v) / 31500 * (h - 42)
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h)
    const points = values.map((v,i) => x(i)+','+y(v))
    let html = [10000,0,-10000].map(v =>
      '<path stroke="'+(v ? '#294154' : '#7592a7')+'" d="M0 '+y(v)+' H'+w+'"/>'+
      '<text x="2" y="'+(y(v)-7)+'">'+(v ? signed(v/1000)+'k' : '0')+'</text>').join('')
    html += '<path stroke="#7295ad" stroke-dasharray="4 5" d="M'+x(index)+' 4 V'+(h-12)+'"/>'+
      '<polyline fill="none" stroke="#b8d5ea" stroke-width="2.5" points="'+points.join(' ')+'"/>'
    for (const k of (w < 480 ? [0,4,6] : [0,2,3,4,5,6])) {
      const anchor = k === 0 ? 'start' : k === 6 ? 'end' : 'middle'
      html += '<text x="'+x(k)+'" y="'+(h+2)+'" text-anchor="'+anchor+'">T'+num(stages[k].tick)+'</text>'
    }
    svg.innerHTML = html + values.map((v,i) =>
      '<circle data-i="'+i+'" cx="'+x(i)+'" cy="'+y(v)+'" r="'+(index===i ? 7 : 4.5)+
      '" stroke="'+(index===i ? 'white' : '#101d29')+'" stroke-width="2" fill="'+color(v)+
      '" style="cursor:pointer"><title>T'+stages[i].tick+'　'+signed(v)+'</title></circle>').join('')
    for (const dot of svg.querySelectorAll('circle')) dot.onclick = () => { index = +dot.dataset.i; render() }
  }
  function render() {
    const s = stages[index], a = s.players[0], b = s.players[side], gap = a.score - b.score
    const wins = side === 2 ? s.winsCounter : s.winsV10
    const time = 'T' + num(s.tick)
    for (const button of buttons) button.setAttribute('aria-pressed', Number(button.dataset.side) === side)
    Array.from(byId('ticks').children).forEach((el,i) => el.setAttribute('aria-pressed', index === i))
    for (const el of document.querySelectorAll('.at')) el.textContent = time
    byId('match').textContent = 'V21.P − ' + b.label
    byId('rival').textContent = b.label
    byId('change').innerHTML = '<div class="callout" style="color:'+color(gap)+'">'+signed(gap)+
      '</div><small>'+time+'　相對對手均分 '+signed(100*gap/b.score,2)+'%　·　領先 '+wins+' / 10 場</small>'
    byId('summary').textContent = time+'　P 平均總分 '+num(a.score)+'，'+b.label+' 平均 '+num(b.score)+
      '。外礦交貨差 '+signed(a.delivered-b.delivered)+'，孵化支出差 '+signed(a.spawn-b.spawn)+
      '，升級投入差 '+signed(a.upgrade-b.upgrade)+'。'
    byId('ledger').innerHTML = rows.map(([name,key]) => {
      const digits = key === 'losses' ? 1 : 0
      return '<tr><td>'+name+'</td><td>'+num(a[key],digits)+'</td><td>'+num(b[key],digits)+
        '</td><td>'+signed(a[key]-b[key],digits)+'</td></tr>'
    }).join('')
    const scores = maps.map(({seed,points}) => ({seed,diff:points[index][0]-points[index][side]}))
      .sort((a,b) => a.diff-b.diff)
    const max = Math.max(1,...scores.map(m => Math.abs(m.diff)))
    byId('maps').innerHTML = scores.map(({seed,diff}) =>
      '<a class="map" href="../../v21p/#'+seed+'/'+s.tick+'/-1" title="播放 '+seed+' · '+time+'">'+
      '<span>'+seed+'</span><span class="axis"><i style="background:'+color(diff)+';width:'+
      (50*Math.abs(diff)/max)+'%;'+(diff<0?'right':'left')+':50%"></i></span><span style="color:'+
      color(diff)+'">'+signed(diff)+' ↗</span></a>').join('')
    plot()
  }
  render()
  window.addEventListener('resize',plot)
}
fetch('metrics.json').then(r => {
  if (!r.ok) throw Error(r.status)
  return r.json()
}).then(setup).catch(error => {
  byId('summary').textContent = '無法讀取成績，請重新整理或從 GitHub 查閱逐局表格。'
  console.error(error)
})
