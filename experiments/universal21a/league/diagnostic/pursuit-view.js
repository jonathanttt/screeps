'use strict'
function pursuitView(d,requested){
  $('pursuitLink').hidden=$('pursuit').hidden=false
  const pick=$('pursuitPick'),arm=$('pursuitArm')
  const sign=v=>(v>0?'+':'')+fmt(v)
  const end=r=>r.stages.at(-1)
  const top=r=>r.peers.slice().sort((a,b)=>b.score-a.score)[0]
  const winners=d.table.filter(t=>t.full).map(t=>t.variant)
  const noise=d.matches.map(m=>Math.abs(end(m.rows[1]).delivered-end(m.rows[0]).delivered))
  $('pursuitNote').textContent=(winners.length?winners.join('、')+' 在八席都領先兩成。':'沒有策略在八席都領先兩成。')+
    (d.promote.length?'進入長局候選的有 '+d.promote.join('、')+'。':'沒有策略通過這輪長局篩選。')+
    ' 短測要比 Anchor 多贏，至少救回一個全敗起點，兩張圖平均分差都改善，且各圖淨收入至少保留 92%。'
  $('pursuitReplay').textContent='Repeat 沿用 Advance 的同一份程式。八席中，兩輪都贏的有 '+d.repeat.wins+
    ' 席，兩輪都領先兩成的有 '+d.repeat.twenty+' 席。三個全敗起點中，穩定翻盤 '+d.repeat.rescue+' 席。'
  table('pursuitPairs',['地圖','起點','合併版領先','重測領先','兩輪都贏','兩輪都贏兩成'],d.matches.map(m=>{
    const a=m.rows[4],b=m.rows[5]
    return [m.seed,(m.hard?'★ ':'')+'<a href="#pursuit/'+m.index+'" data-pair="'+m.index+'">'+m.home+'</a>',
      sign(a.pct)+'%',sign(b.pct)+'%',a.won&&b.won?'是':'—',a.twenty&&b.twenty?'是':'—']
  }))
  const titles={Anchor:'原版',Press:'主房偵察',Relay:'優先補車',Cut:'中立房攔截',Advance:'攔截＋補車',Repeat:'合併版重測'}
  table('pursuitTotals',['策略','第一','救回','領先兩成','發展均分','最低分','淨收入','外礦卸貨','戰損造價','有命中','優先造車'],
    d.table.map(s=>[s.variant+' · '+titles[s.variant],s.wins+'/8',s.rescued+'/3',s.twenty+'/8',
      ...[s.score,s.floor,s.net,s.delivered,s.lost].map(fmt),s.hit+'/8',s.fund+'/8']))
  $('pursuitNoise').textContent='本機引擎建房時給主房 20,000 tick 安全模式。Press 八局專派軍費合計 '+
    fmt(d.table[1].spent*8)+'，同一起點與 Anchor 的卸貨量最多仍差 '+fmt(Math.max(...noise))+'。只有一次重跑，無法估計穩定勝率。'
  pick.replaceChildren(...d.matches.map(m=>new Option((m.hard?'★ ':'')+m.seed+' · '+m.home,m.index)))
  arm.replaceChildren(...d.table.slice(1).map(s=>new Option(s.variant+' · '+titles[s.variant],s.variant)))
  pick.value=String(d.matches.find(m=>String(m.index)===requested)?.index??1)
  arm.value='Advance'
  function draw(){
    const m=d.matches[+pick.value],base=m.rows[0],r=m.rows.find(row=>row.variant===arm.value)
    if(location.hash.startsWith('#pursuit'))history.replaceState(null,'','#pursuit/'+m.index)
    const url=(row,t)=>'../four/#'+(row===base?'':row.variant.toLowerCase()+'-')+[m.seed,m.rotation,t,-1,3].join('/')
    const link=(row,t,label)=>t==null?'—':'<a href="'+url(row,t)+'">'+(label||'T'+fmt(t))+'</a>'
    $('pursuitGrid').innerHTML=m.rows.map(row=>{
      const b=row.inside
      return '<article class="'+(row===r?'current':'')+'"><h4>'+row.variant+' · '+titles[row.variant]+'</h4>'+
        '<p>發展 '+fmt(end(row).score)+'，對 '+top(row).version+' <strong class="'+(row.won?'good':'bad')+'">'+sign(row.pct)+'%</strong></p>'+
        '<p>卸貨 '+fmt(end(row).delivered)+'，淨收入 '+fmt(end(row).net)+'</p>'+
        (b?'<p>專派軍費 '+fmt(b.spent)+'／下單 '+fmt(b.requested)+'，命中 '+fmt(b.hits)+' 次<br>優先造車 '+b.orders+' 輛／下單 '+(row.firstOffers+row.secondOffers)+' 筆</p>':'<p>沿用原版護航與造車規則。</p>')+
        link(row,4000,'看結局 ↗')+'　'+link(row,row.credit,'首筆卸貨 T'+fmt(row.credit))+'</article>'
    }).join('')
    table('pursuitMargin',['策略','最強對手','我方發展差','對手發展差','分差改善','我方淨收入差','末段淨收入差'],
      m.rows.slice(1).map(row=>[row.variant,top(row).version,sign(end(row).score-end(base).score),sign(top(row).score-top(base).score),
        sign(row.gap-base.gap),sign(end(row).net-end(base).net),sign(row.tail-base.tail)]))
    const series=row=>row.stages.map((s,i)=>s.delivered-(row.stages[i-1]?.delivered||0))
    const x=series(base),y=series(r),peak=Math.max(...x,...y,1)
    $('pursuitLegend').textContent='每 500 tick 確認卸貨。灰藍為 Anchor，綠色為 '+r.variant+'。點柱子可跳到回放。'
    $('pursuitPlot').innerHTML=y.map((v,i)=>{
      const t=(i+1)*500,label='T'+t+' · Anchor '+fmt(x[i])+' · '+r.variant+' '+fmt(v)
      return '<a href="'+url(r,t)+'" aria-label="'+label+'" title="'+label+'"><span style="height:'+100*x[i]/peak+
        '%"></span><span style="height:'+100*v/peak+'%"></span><b>'+t+'</b></a>'
    }).join('')
    const k=y.map((n,i)=>n-x[i]),low=k.indexOf(Math.min(...k))
    $('pursuitCaption').textContent='相對原版，差額最低的區間是 T'+fmt(low*500)+'–'+fmt((low+1)*500)+
      '，卸貨 '+fmt(y[low])+'，原版 '+fmt(x[low])+'，差額 '+sign(k[low])+'。'
    table('pursuitRoutes',['礦線','首輛空車入房','首次入帳','末次入帳','最長空窗','入房次數','優先訂單','估計入帳'],
      r.routes.map((a,i)=>[a.room+' · '+(i+1),link(r,a.firstEmpty),link(r,a.credit),link(r,a.last),fmt(a.gap),a.arrivals,a.cars.length,fmt(a.total)]))
    table('pursuitOps',['房間','首次發現','專派孵化','首次進場','對單位開火','最後觀測'],
      r.intel.length?r.intel.map(a=>[a.room,link(r,a.seen),a.deployed.map(t=>link(r,t)).join(' ')||'—',
        link(r,a.entry),a.shots,a.protected?'受保護':'可交戰']):[['本局無專派目標','—','—','—','—','—']])
  }
  $('pursuitPairs').onclick=e=>{
    const a=e.target.closest('a[data-pair]')
    if(!a)return
    e.preventDefault()
    pick.value=a.dataset.pair
    arm.value='Repeat'
    history.replaceState(null,'','#pursuit/'+pick.value)
    draw()
    pick.scrollIntoView({block:'center'})
  }
  pick.onchange=arm.onchange=draw
  draw()
}
