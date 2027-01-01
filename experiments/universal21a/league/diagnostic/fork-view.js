'use strict'
function drawBranchPlot(plot,paths,names,colors,i,key){
  const values=paths.flatMap(a=>a.frames.map(f=>f[key]))
  const low=Math.min(0,...values),high=Math.max(low+1,...values)
  const g=plot.getContext('2d'),w=plot.width,h=plot.height
  const x=n=>105+n*(w-145)/30,y=n=>h-51-(n-low)*(h-130)/(high-low)
  g.fillStyle='#fffef7'
  g.fillRect(0,0,w,h)
  g.lineWidth=1
  g.font='19px system-ui,sans-serif'
  for(let j=0;j<=4;j++){
    const v=low+(high-low)*j/4
    g.fillStyle='#526579'
    g.textAlign='right'
    g.fillText(fmt(Math.round(v)),94,y(v)+6)
    g.fillStyle='#d6dfe4'
    g.fillRect(x(0),y(v),x(30)-x(0),1.5)
  }
  g.textAlign='center'
  for(let n=0;n<=30;n+=5){
    g.fillStyle='#526579'
    g.fillText('+'+fmt(n*50),x(n),h-17)
  }
  g.fillStyle='#17476b'
  g.fillRect(x(i)-1,58,2,h-98)
  paths.forEach((a,k)=>{
    g.strokeStyle=g.fillStyle=colors[k]
    g.setLineDash(k===1?[7,6]:[])
    g.lineWidth=4
    g.beginPath()
    a.frames.forEach((f,n)=>n?g.lineTo(x(n),y(f[key])):g.moveTo(x(n),y(f[key])))
    g.stroke()
    g.beginPath()
    g.arc(x(i),y(a.frames[i][key]),6,0,Math.PI*2)
    g.fill()
    g.font='bold '+(paths.length===5?18:20)+'px system-ui,sans-serif'
    g.fillText(names[a.arm]+'  '+fmt(a.frames[i][key]),(k+.5)*w/paths.length,35)
  })
}
// Branch timelines are local time from the shared checkpoint, not match time.
function forkView(data,requested){
  const $=id=>document.getElementById(id)
  $('fork').hidden=$('forkLink').hidden=false
  const names={Base:'原版 A',Repeat:'原版 B',Wait:'留預算',Fit:'縮車身'}
  const colors=['#24559c','#597ba7','#b54622','#087154']
  const fields={net:'累計淨收入',delivered:'外礦交回',upgrades:'升級點',spawn:'孵化費',truck:'外礦車費',army:'武裝單位費用',liquid:'手上能源',lost:'受擊消失造價',trucks:'現役外礦車'}
  const reason={same:'同一筆訂單，之前的經濟和單位取樣相同',world:'下單前的取樣已經不同',order:'沒有重現同一筆訂單',noBid:'原版 A 沒有重現缺錢的訂單'}
  const role={rc:'外礦車',rm:'外礦工',rv:'預約',m:'主礦工',u:'升級',b:'建築',c:'主房車',w:'工人',scout:'偵察'}
  const sets=data.comparisons
  const [all,strict]=data.summaries
  const qualified=strict.effects.filter(r=>r.passes).map(r=>names[r.arm])
  $('forkDecision').textContent='共 '+all.n+' 個存檔，每個重跑四次。有 '+strict.n+' 組符合下單前比對條件。'+
    (qualified.length?qualified.join('、')+' 通過短測，仍要驗證長局。':'兩個方案都還沒通過短測。')
  table('forkEffects',['樣本','方案','淨收入較高','平均淨收入差','原版重跑差','交回差','升級差','孵化費差','武裝費差','戰損差'],
    data.summaries.flatMap(g=>g.effects.map(x=>[g.group==='all'?'全部':'下單前相符',names[x.arm],x.wins+' / '+g.n,
      ...[x.means.net,x.noise,x.means.delivered,x.means.upgrades,x.means.spawn,x.means.army,x.means.lost].map(fmt)])))
  table('forkTrend',['方案','更改排程','經過 tick','淨收入差','原版重跑差','交回差','孵化費差'],strict.effects.flatMap(e=>
    e.path.map(x=>[names[e.arm],e.changed+' / '+e.stable,...[x.t,x.net,x.noise,x.delivery,x.cost].map(fmt)])))
  table('forkCoverage',['地圖','起點','輪換','觀察至','存檔數','下單前相符'],data.coverage.map(r=>
    [r.seed,r.room,r.rotation+1,fmt(r.until),r.count,r.matched]))
  const fit=sets.filter(s=>s.match).map(s=>s.deltas.Fit)
  if(fit.length){
    const sorted=fit.map(r=>r.net).sort((a,b)=>a-b)
    const med=(sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2
    $('forkReading').textContent='下單前相符的 '+fit.length+' 組裡，縮車有 '+fit.filter(r=>r.upgrades>0).length+
      ' 組升級點增加，淨收入增加的有 '+fit.filter(r=>r.net>0).length+' 組，淨收入差中位數為 '+fmt(med)+'。'
  }
  const pick=$('forkPick'),seek=$('forkSeek'),metric=$('forkMetric'),plot=$('forkPlot')
  pick.replaceChildren(...sets.map(s=>new Option(s.seed+' · '+s.room+' · T'+fmt(s.tick),s.key)))
  pick.value=sets.find(s=>s.key===requested)?.key||sets.find(s=>s.match)?.key||sets[0].key
  metric.replaceChildren(...Object.entries(fields).map(([k,v])=>new Option(v,k)))
  let timer
  function stop(){
    clearInterval(timer)
    timer=null
    $('forkPlay').textContent='播放'
  }
  const current=()=>sets.find(r=>r.key===pick.value)
  function draw(){
    const s=current(),i=+seek.value,key=metric.value
    $('forkTime').textContent='T'+fmt(s.tick+i*50)+'  ·  +'+fmt(i*50)+' tick'
    drawBranchPlot(plot,s.arms,names,colors,i,key)
    table('forkRows',['分支','淨收入','主房採出','外礦交回','孵化費','建造修補及塔','升級','車數','外礦車費','武裝費','戰損'],s.arms.map(a=>{
      const r=a.frames[i]
      return [names[a.arm],...[r.net,r.local,r.delivered,r.spawn,r.other,r.upgrades,r.trucks,r.truck,r.army,r.lost].map(fmt)]
    }))
    table('forkOrders',['分支','首筆缺口','介入次數','同線接班開孵','截至目前最近三張孵化單'],s.arms.map(a=>{
      const t=i*50,f=a.first
      const orders=a.orders.filter(o=>o.t<=t).slice(-3).map(o=>'+'+o.t+' '+(o.military?'武裝':role[o.role]||o.role)+' '+fmt(o.price))
      return [names[a.arm],f?fmt(f.bank)+' / '+fmt(f.cost):'—',a.used,a.next?'+'+a.next:'—',orders.join('　')||'—']
    }))
  }
  pick.onchange=()=>{
    stop()
    const s=current(),d=s.deltas.Fit
    if(location.hash.startsWith('#fork'))history.replaceState(null,'','#fork/'+s.key)
    $('forkContext').textContent=reason[s.why]+'。存檔 T'+fmt(s.tick)+'，四個分支各跑 '+fmt(s.horizon)+
      ' tick。縮車相對原版，交回差 '+fmt(d.delivered)+'，孵化費差 '+fmt(d.spawn)+'，淨收入差 '+fmt(d.net)+'，升級差 '+fmt(d.upgrades)+'。'
    seek.value=30
    draw()
  }
  seek.oninput=()=>{stop();draw()}
  metric.onchange=draw
  plot.onclick=e=>{
    const r=plot.getBoundingClientRect()
    seek.value=Math.round(((e.clientX-r.left)*plot.width/r.width-105)*30/(plot.width-145))
    seek.oninput()
  }
  $('forkPlay').onclick=()=>{
    if(timer)return stop()
    if(+seek.value===30)seek.value=0
    draw()
    $('forkPlay').textContent='暫停'
    timer=setInterval(()=>{
      seek.value=+seek.value+1
      draw()
      if(+seek.value===30)stop()
    },350)
  }
  const examples=sets.filter(s=>s.match).find(s=>s.deltas.Fit.net>0&&sets.some(x=>x.match&&x.seed===s.seed&&x.room===s.room&&x.deltas.Fit.net<0))
  const pair=sets.filter(s=>s.match&&s.seed===examples?.seed&&s.room===examples?.room)
  for(const sign of [1,-1]){
    const row=pair.filter(s=>s.deltas.Fit.net*sign>0).sort((a,b)=>sign*(b.deltas.Fit.net-a.deltas.Fit.net))[0]
    if(!row)continue
    const btn=document.createElement('button')
    btn.textContent=row.room+' · T'+fmt(row.tick)+' · '+(sign===1?'縮車多賺 ':'縮車少賺 ')+fmt(Math.abs(row.deltas.Fit.net))
    btn.onclick=()=>{pick.value=row.key;metric.value='net';pick.onchange()}
    $('forkExamples').append(btn)
  }
  pick.onchange()
}
