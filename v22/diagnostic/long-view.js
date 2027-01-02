'use strict'
function longView(rounds,requested){
  $('longLink').hidden=$('long').hidden=false
  const pick=$('longPick'),arm=$('longArm'),time=$('longTime')
  const sign=n=>(n>0?'+':'')+fmt(n)
  const margin=(a,b)=>sign(100*(a.score/b.score-1))+'%'
  arm.replaceChildren(...rounds.map(r=>new Option(r.variant,r.variant)))
  arm.value=rounds.at(-1).variant
  arm.hidden=rounds.length===1
  const rows=rounds[0].rows
  pick.replaceChildren(...rows.map(r=>new Option(r.seed+' · '+r.home,r.index)))
  pick.value=String(rows.find(r=>String(r.index)===requested)?.index??7)
  time.replaceChildren(...rows[0].data.map(([s],i)=>new Option('T'+fmt(s.t),i)))
  time.value='3'
  const pct=(x,y)=>100*(x.score/y.score-1)
  table('longSummary',['版本','第一','領先兩成','最差分差','平均發展分','平均淨收入','平均外礦交貨'],rounds.map(({variant,rows})=>{
    const pairs=rows.map(r=>r.data.at(-1))
    const avg=key=>fmt(pairs.reduce((n,[a])=>n+a[key],0)/pairs.length)
    return [variant,pairs.filter(([a,b])=>a.score>b.score).length+' / 8',
      pairs.filter(([a,b])=>a.score>=1.2*b.score).length+' / 8',
      sign(Math.min(...pairs.map(([a,b])=>pct(a,b))))+'%',avg('score'),avg('net'),avg('delivered')]
  }))
  const stuck=rows.filter(r=>rounds.every(v=>{
    const [a,b]=v.rows.find(x=>x.index===r.index).data.at(-1)
    return a.score<=b.score
  }))
  $('longRobust').textContent=stuck.length?'各版都沒拿到第一的起點有 '+stuck.length+' 個。'+stuck.map(r=>r.seed+' '+r.home).join('、')+'。':'每個起點都至少有一個版本曾經拿下第一。'
  function draw(){
    const round=rounds.find(r=>r.variant===arm.value),list=round.rows
    const pairs=list.map(r=>r.data.at(-1))
    const count=fn=>pairs.filter(([a,b])=>fn(a,b)).length
    const r=list.find(r=>r.index===+pick.value),stage=r.data[+time.value]
    const [a,b]=stage
    const link=(r,t,i,variant=round.variant)=>'../four/#'+variant.toLowerCase()+'-'+[r.seed,r.rotation,t,-1,i].join('/')
    $('longNote').textContent=round.variant+' 在八個起點拿下 '+count((x,y)=>x.score>y.score)+' 場第一，'+
      count((x,y)=>x.score>=y.score*1.2)+' 場領先至少兩成。兩張已知地圖各輪換四個起點，每局 20,000 tick。'
    table('longBoard',['地圖','起點','最強對手','終局分差 %','外礦交貨差','孵化支出差','淨收入差','回放'],list.map((m,k)=>{
      const [x,y]=pairs[k]
      return [m.seed,'<a data-seat="'+m.index+'" href="#long/'+m.index+'">'+m.home+'</a>',y.player,margin(x,y),
        sign(x.delivered-y.delivered),sign(x.spawn-y.spawn),sign(x.net-y.net),'<a href="'+link(m,x.t,3)+'">看終局</a>']
    }))
    $('longBoard').querySelectorAll('[data-seat]').forEach(el=>el.onclick=e=>{
      e.preventDefault();pick.value=el.dataset.seat;time.value='3';draw();pick.focus()
    })
    const positions={Dividend:0,Pace:1,Harbor:2,Long:3,Greed:3,Clear:3}
    table('longVersions',['版本','發展分','當時最強對手','分差','外礦交貨','軍費','淨收入','升級'],rounds.map(v=>{
      const m=v.rows.find(x=>x.index===r.index),[x,y]=m.data[+time.value]
      return ['<a href="'+link(m,x.t,3,v.variant)+'">'+v.variant+'</a>',fmt(x.score),y.player,margin(x,y),
        fmt(x.delivered),fmt(x.military),fmt(x.net),fmt(x.upgrades)]
    }))
    table('longDetails',['選手','發展分','升級點','主房採出','外礦交回','孵化支出','其中軍費','預約動作','淨收入','戰損造價'],stage.map(x=>[
      '<a href="'+link(r,x.t,positions[x.player])+'">'+x.player+'</a>',
      ...[x.score,x.upgrades,x.local,x.delivered,x.spawn,x.military,x.reserve,x.net,x.lost].map(fmt)
    ]))
    const diff=k=>sign(a[k]-b[k])
    $('longCaption').textContent='T'+fmt(a.t)+'，'+a.player+' 相對此時最高分對手 '+b.player+' 的發展分差為 '+margin(a,b)+
      '。主房採出差 '+diff('local')+'，外礦交貨差 '+diff('delivered')+'，孵化支出差 '+diff('spawn')+
      '，扣除建造、修復和塔耗後，累計淨收入差 '+diff('net')+'。'
    const m=a.presence
    $('longPresence').textContent='平均每次觀測有 '+fmt(m.minerRooms/m.samples)+' 間外房能看到我方礦工。敵方戰鬥單位與我方礦工同房的 '+
      fmt(m.contested)+' 個房間樣本中，有 '+fmt(m.unguarded)+' 次我方戰鬥單位不在場。每 50 tick 取樣一次，同房不代表交火。'
    if(location.hash.startsWith('#long'))history.replaceState(null,'','#long/'+r.index)
  }
  pick.onchange=arm.onchange=time.onchange=draw
  draw()
}
