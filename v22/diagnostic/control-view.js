'use strict'
function controlView({samples,summary},requested){
  $('control').hidden=$('controlLink').hidden=false
  const names={Base:'原版 A',Repeat:'原版 B',Claim:'搶預約',Guard:'調兵',Pair:'合用'}
  const colors=['#184c85','#7996b5','#ad4216','#007458','#753589']
  const {n,effects,interaction,noise}=summary
  const winners=effects.filter(e=>e.pass).map(e=>names[e.arm])
  $('controlDecision').textContent=n+' 份存檔各跑五次，原版重跑兩次的淨收入平均相差 '+fmt(noise.net)+'。'+
    (winners.length?winners.join('、')+' 通過短測，待驗證長局。':'沒有方案通過短測。')
  table('controlEffects',['方案','淨收入勝出','平均差','中位差','最差一次','交回差','升級差','戰損差','新規則預約／調兵局數'],
    effects.map(e=>[names[e.arm],e.wins+' / '+n,...[e.means.net,e.median,e.min,e.means.delivered,e.means.upgrades,e.means.lost].map(fmt),e.paid+' ／ '+e.moves]))
  table('controlMaps',['地圖','方案','起點數','存檔數','淨收入差'],effects.flatMap(e=>e.byMap.map(r=>[r.seed,names[e.arm],r.seats,r.n,fmt(r.net)])))
  $('controlInteraction').textContent='合用的淨收入變化減去兩個單項的變化總和為 '+fmt(interaction.net)+'。短測要求新規則有實際行動、平均改善大於重跑差、中位數與相對最強對手的領先量改善為正，且兩張圖各自改善。'
  const pick=$('controlPick'),room=$('controlRoom'),metric=$('controlMetric'),seek=$('controlSeek'),plot=$('controlPlot'),play=$('controlPlay')
  const labels={net:'淨收入',lead:'對最佳對手領先量',delivered:'實際交回',remote:'外礦採出',upgrades:'升級點',reserve:'我方預約房間 × tick',foreign:'敵方預約房間 × tick',double:'雙礦站位房間 × tick',mixed:'共用礦點房間 × tick',lost:'戰損',cost:'預約兵費用',moves:'調兵次數'}
  metric.replaceChildren(...Object.entries(labels).map(([k,label])=>new Option(label,k)))
  pick.replaceChildren(...samples.map(s=>new Option(s.seed+' · '+s.home+' · T'+fmt(s.tick),s.key)))
  const acted=s=>s.paths.reduce((total,p)=>total+p.frames.at(-1).paid+p.frames.at(-1).moves,0)
  pick.value=samples.find(s=>s.key===requested)?.key||samples.slice().sort((a,b)=>acted(b)-acted(a))[0].key
  for(const s of samples){
    if(!acted(s))continue
    const b=document.createElement('button')
    b.textContent=s.home+' · T'+fmt(s.tick)
    b.onclick=()=>{pick.value=s.key;pick.onchange()}
    $('controlExamples').append(b)
  }
  const current=()=>samples.find(s=>s.key===pick.value)
  let timer
  function stop(){
    clearInterval(timer)
    timer=null
    play.textContent='播放'
  }
  function draw(){
    const s=current(),i=+seek.value
    $('controlTime').textContent='T'+fmt(s.tick+50*i)+'  ·  +'+fmt(50*i)+' tick'
    drawBranchPlot(plot,s.paths,names,colors,i,metric.value)
    table('controlValues',['分支','淨收入','領先量','主房採出','外礦採出','實際交回','孵化費','升級點','新規則出價','新規則孵化','全部預約兵開孵','現役調兵'],s.paths.map(p=>{
      const r=p.frames[i]
      return [names[p.arm],...[r.net,r.lead,r.local,r.remote,r.delivered,r.spawn,r.upgrades,r.bids,r.paid,r.rv,r.moves].map(fmt)]
    }))
  }
  room.onchange=()=>table('controlMines',['分支','在房','靠礦','雙礦都有人','與對手同礦','我方預約','對方預約','我方採出','對方採出','分房交回','預約費'],current().paths.map(p=>{
    const r=p.rooms[room.value]||{}
    return [names[p.arm],...['present','near','double','mixed','reserve','foreign','mine','rivals','credited','cost'].map(k=>fmt(r[k]||0))]
  }))
  pick.onchange=()=>{
    stop()
    seek.value=30
    const s=current(),rooms=[...new Set(s.paths.flatMap(p=>Object.keys(p.rooms)))]
    const size=n=>Math.max(...s.paths.map(p=>p.rooms[n]?.mine||0))
    room.replaceChildren(...rooms.sort((a,b)=>size(b)-size(a)||a.localeCompare(b)).map(n=>new Option(n,n)))
    if(location.hash.startsWith('#control'))history.replaceState(null,'','#control/'+s.key)
    room.onchange()
    draw()
  }
  metric.onchange=draw
  seek.oninput=()=>{stop();draw()}
  plot.onclick=e=>{
    const b=plot.getBoundingClientRect()
    seek.value=Math.round(((e.clientX-b.left)*plot.width/b.width-105)*30/(plot.width-145))
    seek.oninput()
  }
  play.onclick=()=>{
    if(timer)return stop()
    if(+seek.value===30)seek.value=0
    draw()
    play.textContent='暫停'
    timer=setInterval(()=>{
      seek.value=+seek.value+1
      draw()
      if(+seek.value===30)stop()
    },350)
  }
  pick.onchange()
}
