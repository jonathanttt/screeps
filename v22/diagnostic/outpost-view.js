'use strict'
function outpostView(d,requested){
  $('outpost').hidden=$('outpostLink').hidden=false
  const pick=$('outpostPick'),choice=$('outpostMode'),seek=$('outpostSeek')
  const titles={C6:'C6 原版',Open:'Open 放寬工地',Split:'Split 雙線',Surplus:'Surplus 提撥儲備',Swift:'Swift 快速礦工'}
  const cases={roads:'西線有工地',contact:'西線遭攔截',north:'北線遭攔截',cold:'無西線起始視野'}
  const notes={roads:'開局提供 200 tick 西線視野，兩條線都沒有武裝干擾。',
    contact:'開局提供 200 tick 西線視野。T750 在西線礦口附近放入 2 遠攻、2 移動的追兵，約 T1,100 消失。',
    north:'開局提供 200 tick 西線視野。T260 在北線入口放入 5 遠攻、5 移動的追兵，約 T710 消失。',
    cold:'沒有預先提供西線視野，讓各版自己偵察。兩條線都沒有武裝干擾。'}
  const roles={rm:'礦工',rc:'搬運車',rv:'預約兵'}
  const names={north:'北線',west:'西線',other:'其他',home:'主房'}
  const desc={C6:'原版一次選一間外房，遇到外國工地暫停進入。',
    Open:'單線規則照舊，只允許僅有道路工地的普通房通過工地檢查。',
    Split:'主線先補人。有餘力才在鄰房試派一礦一車，看到交貨才考慮加車。',
    Swift:'沿用雙線策略，試採礦工由 1 MOVE 加到 4 MOVE，單價從 400 增為 550。',
    Surplus:'沿用雙線策略，將試採線估計回款超過試採孵化費的半數加到庫存目標，最多多留 1,600。'}
  const sign=n=>(n>0?'+':'')+fmt(n)
  const stamp=n=>n?'T'+fmt(n):'—'
  const metrics=[['north','北線交貨','#335d99'],['west','西線交貨','#00725c'],['westBill','西線孵化','#b5581c'],['stock','倉庫','#79428d']]
  pick.replaceChildren(...d.groups.map(g=>new Option(cases[g.scenario],g.scenario)))
  choice.replaceChildren(...d.groups[0].rows.map(r=>new Option(titles[r.mode],r.mode)))
  pick.value=Object.hasOwn(cases,requested)?requested:'roads'
  choice.value='Surplus'
  const plot=$('outpostPlot')
  function draw(){
    const g=d.groups.find(x=>x.scenario===pick.value),r=g.rows.find(x=>x.mode===choice.value),f=r.frames[+seek.value]
    const delta=r.delta
    if(location.hash.startsWith('#outpost'))history.replaceState(null,'','#outpost/'+pick.value)
    $('outpostCase').textContent=notes[g.scenario]+' '+desc[r.mode]
    $('outpostNote').textContent='到 T1,800，'+titles[r.mode]+' 相對 C6 餘額 '+sign(delta.afterSpawn)+
      '，升級 '+sign(delta.upgrades)+'，庫存 '+sign(delta.stock)+'。北線交貨 '+sign(delta.north)+
      '，西線交貨 '+sign(delta.west)+'，全隊孵化支出 '+sign(delta.spawn)+'。'
    table('outpostLedger',['策略','扣孵化餘額','比原版','升級','庫存','北線交貨','西線交貨','西線首筆','全隊孵化','戰損'],
      g.rows.map(x=>{
        const a=x.frames.at(-1)
        return [titles[x.mode],fmt(a.afterSpawn),sign(x.delta.afterSpawn),fmt(a.upgrades),fmt(a.stock),fmt(a.north),
          fmt(a.west),stamp(x.first.west),fmt(a.spawn),fmt(a.loss)]
      }))
    $('outpostLedger').querySelectorAll('tbody tr')[g.rows.indexOf(r)].classList.add('active')
    const w=Math.max(320,plot.clientWidth||600),h=w<500?212:244
    const limit=Math.ceil(Math.max(...r.frames.flatMap(v=>metrics.map(([k])=>v[k])))/2000)*2000
    const x=t=>52+(w-72)*t/d.limit,y=n=>h-29-(h-52)*n/limit
    const band=g.scenario==='contact'?[750,1100]:g.scenario==='north'?[260,710]:null
    let svg='<svg role="img" aria-label="兩線交貨、孵化支出與庫存" viewBox="0 0 '+w+' '+h+'">'
    if(band)svg+='<rect x="'+x(band[0])+'" y="10" width="'+(x(band[1])-x(band[0]))+'" height="'+(h-39)+'" fill="#fbe1d9"/><text class="mark" x="'+(x(band[0])+2)+'" y="23">遇襲</text>'
    for(const n of [0,.25,.5,.75,1]){
      svg+='<path class="track" d="M52 '+y(n*limit)+' H'+(w-20)+'"/><text x="46" y="'+(y(n*limit)+4)+'" text-anchor="end">'+fmt(n*limit)+'</text>'
      svg+='<text x="'+x(d.limit*n)+'" y="'+(h-7)+'" text-anchor="middle">'+(n*d.limit)+'</text>'
    }
    for(const [key,,color] of metrics)svg+='<polyline stroke="'+color+'" fill="none" stroke-width="2.5" points="'+
      r.frames.map(v=>x(v.tick)+','+y(v[key])).join(' ')+'"/>'
    svg+='<path stroke="#596b72" stroke-dasharray="3 3" d="M'+x(f.tick)+' 10 V'+(h-29)+'"/>'
    for(const [key,,color] of metrics)svg+='<circle class="point" cx="'+x(f.tick)+'" cy="'+y(f[key])+'" r="4" fill="'+color+'"/>'
    plot.innerHTML=svg+'</svg>'
    $('outpostLegend').innerHTML=metrics.map(([k,title,color])=>'<span style="color:'+color+'">● '+title+' '+fmt(f[k])+'</span>').join('')
    $('outpostStatus').textContent=stamp(f.tick)+'　主線 '+(names[f.primary]||'暫停')+'，試採 '+(names[f.secondary]||'無')+
      '。西線累計採出 '+fmt(f.westMined)+'，交貨扣掉西線孵化剩 '+fmt(f.west-f.westBill)+'，全隊扣孵化餘額 '+fmt(f.afterSpawn)+'。'
    const list=r.orders.filter(([t,role,z])=>roles[role]&&z==='west'&&t<=f.tick)
    table('outpostOrders',['開孵','西線單位','能源','任務'],list.length?list.map(([t,role,,price,trial])=>
      [stamp(t),roles[role],price,trial?'試採':'主線']):[['—','尚無西線訂單','—','—']])
  }
  pick.onchange=choice.onchange=seek.oninput=draw
  plot.onclick=e=>{
    const x=e.clientX-plot.getBoundingClientRect().left-52
    seek.value=String(Math.round(36*x/Math.max(1,plot.clientWidth-72)))
    draw()
  }
  window.addEventListener('resize',draw)
  draw()
}
