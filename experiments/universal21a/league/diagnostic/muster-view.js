'use strict'
function musterView(data,post,requested){
  $('muster').hidden=$('musterLink').hidden=false
  const {samples,units,n,base,muster,delta,noise}=data
  $('musterNote').textContent='原來 15 份中場存檔中，'+n+' 份有外礦工失去所有 WORK，共 '+units+' 隻。修正後每份存檔平均淨收入差 '+fmt(delta.net)+'，同方案重跑的平均絕對差為 '+fmt(noise.net)+'。'
  table('musterEffects',['每份存檔平均','缺工仍列在職','補礦工','受影響礦線採出','全隊外礦交回','全隊淨收入','升級點','戰損'],
    [['原版',base],['讓位',muster],['讓位減原版',delta],['重跑絕對差',noise]].map(([label,r])=>[label,...[r.blocked,r.miners,r.output,r.delivered,r.net,r.upgrades,r.lost].map(fmt)]))
  const pick=$('musterPick')
  pick.replaceChildren(...samples.map(s=>new Option(s.seed+' · '+s.home+' · T'+fmt(s.tick),s.key)))
  pick.value=samples.find(s=>s.key===requested)?.key||samples.slice().sort((a,b)=>b.initial.length-a.initial.length)[0].key
  pick.onchange=()=>{
    const s=samples.find(a=>a.key===pick.value)
    if(location.hash.startsWith('#muster'))history.replaceState(null,'','#muster/'+s.key)
    $('musterContext').textContent='T'+fmt(s.tick)+' 有 '+s.initial.length+' 隻礦工已無法採礦。派往 '+
      s.initial.map(x=>x.room).join('、')+'。下表為分岔後 750 tick 的結果。'
    const labels={Original:'原版 A',Repeat:'原版 B',Muster:'讓位 A',Again:'讓位 B'}
    table('musterRuns',['分支','讓位次數','缺工仍列在職','補礦工','首次採出','受影響礦線採出','外礦交回','淨收入','升級點'],s.paths.map(p=>{
      const v=p.frames.at(-1)
      return [labels[p.arm],v.relieved,v.blocked,v.miners,v.first==null?'—':'+'+v.first,...[v.output,v.delivered,v.net,v.upgrades].map(fmt)]
    }))
  }
  pick.onchange()
  if(!post)return
  const a=post.groups[0]
  $('postSummary').textContent='從 '+post.maps+' 張舊圖 T5,000 後取 500 tick 的不重疊區間，限定無人預約的取樣，且這段對手沒採出、我方至少 8 次有礦工在礦旁。'+fmt(a.n)+' 段中，有 '+fmt(a.low)+' 段採出不到 625。下列 '+post.cases.length+' 段採出為零，十次取樣礦工都空手、附近有車、房內沒有對手攔截兵。'
  table('postRows',['地圖','起點','選手','礦房','開始','場上回放'],post.cases.map(s=>[
    s.seed,s.home,s.version,s.room,fmt(s.start),'<a href="../four/#'+[s.seed,s.rotation,s.start,s.index,s.watch].join('/')+'">查看 ↗</a>'
  ]))
}
