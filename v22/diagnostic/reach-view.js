'use strict'
function reachView(study,requested){
  $('reachLink').hidden=$('reach').hidden=false
  const pick=$('reachPick'),seek=$('reachSeek')
  const names={
    Anchor:'沿用原本開局，等主房礦工、車和升級工或工人就位才外採。',
    Launch:'主房雙礦有人、至少 6 WORK 和兩車時提早競標。受襲後也能優先開一條新線。',
    Stride:'長路線的 300 能源礦工用兩個 MOVE，少一個 CARRY，採出的能源落地等車。',
    Reach:'同時使用 Launch 的派工條件和 Stride 的快速礦工。'
  }
  const sign=n=>(n>0?'+':'')+fmt(n)
  const best=study.table.slice().sort((a,b)=>b.score-a.score)[0]
  const anchor=study.table[0]
  $('reachNote').textContent='八席平均發展分最高的是 '+best.variant+'，相對 Anchor '+sign((best.score/anchor.score-1)*100)+
    '%。'+(study.pass.length?'通過兩圖短測的版本有 '+study.pass.join('、')+'。':'沒有版本同時通過兩張圖的短測。')+
    ' 這批資料只比較開局。'
  table('reachTotals',['策略','首次採出','首次入境','首次卸貨','外礦採出','外礦卸貨','淨收入','升級','發展分','同場第一','領先 ≥20%'],
    study.table.map(a=>[a.variant,...[a.mining,a.delivery,a.credit,a.mined,a.delivered,a.net,a.upgrades,a.score].map(fmt),
    a.wins+' / '+a.n,a.twenty+' / '+a.n]))
  table('reachGate',['地圖','策略','觸發起點','發展均分','最強對手均分','領先幅度','末段淨收入','最低分','戰損造價','短測'],
    study.maps.flatMap(m=>m.table.map(a=>[m.seed,a.variant,a.variant==='Anchor'?'基準':a.activated+' / '+a.n,fmt(a.score),fmt(a.peer),
      sign(a.lead)+'%',fmt(a.tail),fmt(a.floor),fmt(a.lost),a.variant==='Anchor'?'基準':a.pass?'通過':'未過'])))
  const arm=$('reachArm')
  arm.replaceChildren(...study.table.slice(1).map(a=>new Option(a.variant,a.variant)))
  arm.value='Reach'
  function bridge(){
    const v=study.table.find(a=>a.variant===arm.value)
    const delta=key=>v[key]-anchor[key]
    const bins=[['主房採出',delta('local')],['外礦卸貨',delta('delivered')],['孵化省下',-delta('spawn')],
      ['建造省下',-delta('build')],['維修省下',-delta('repair')],['防禦塔省下',-delta('tower')],['淨收入差額',delta('net')]]
    const peak=Math.max(1,...bins.map(([,v])=>Math.abs(v)))
    $('reachBridge').innerHTML=bins.map(([label,n])=>{
      const w=50*Math.abs(n)/peak,color=n<0?'#aa473f':'#087250'
      return '<div><span>'+label+'</span><i aria-hidden="true"><b style="background:'+color+';left:'+(n<0?50-w:50)+'%;width:'+w+'%"></b></i>'+
        '<strong style="color:'+color+'">'+sign(n||0)+'</strong></div>'
    }).join('')
    $('reachFlow').textContent=v.variant+' 相對 Anchor，外礦採出 '+sign(delta('mined'))+'，可追溯的地面耗損 '+sign(delta('decay'))+
      '，確認卸貨 '+sign(delta('delivered'))+'。只有確認卸貨才列入外礦收入。八席中有 '+
      study.matches.filter(m=>m.rows.find(r=>r.variant===v.variant).stages.at(-1).net>m.rows[0].stages.at(-1).net).length+' 席淨收入增加。'
  }
  arm.onchange=bridge
  bridge()
  pick.replaceChildren(...study.matches.map(a=>new Option(a.seed+' · '+a.home,a.index)))
  const initial=study.matches.find(a=>String(a.index)===requested)||study.matches.find(a=>a.index===6)||study.matches[0]
  pick.value=String(initial.index)
  function draw(){
    const a=study.matches.find(r=>r.index===+pick.value)
    const k=+seek.value-1,t=a.rows[0].stages[k].t
    if(location.hash.startsWith('#reach'))history.replaceState(null,'','#reach/'+a.index)
    const link=(arm,tick,txt)=>{
      const code=arm==='Anchor'?'':arm.toLowerCase()+'-'
      return '<a href="../four/#'+code+[a.seed,a.rotation,tick,-1,3].join('/')+'">'+txt+'</a>'
    }
    const v=b=>b.stages[k]
    const change=(b,key)=>{
      const delta=v(b)[key]-v(a.rows[0])[key]
      return '<strong class="'+(delta<0?'drop':'gain')+'">'+sign(delta)+'</strong>'
    }
    $('reachTime').textContent='T'+fmt(t)
    $('reachPages').innerHTML=a.rows.map(b=>{
      const events=[['採出',b.mining],['入境',b.delivery],['卸貨',b.credit],['RCL 2',b.rcl2]]
      return '<article><h4>'+b.variant+'</h4><p>'+names[b.variant]+'</p>'+
        '<ol>'+events.map(([title,x])=>'<li>'+title+(x==null?' —':link(b.variant,x,'T'+fmt(x)))+'</li>').join('')+'</ol>'+
        '<p>'+link(b.variant,t,'T'+fmt(t)+' ↗')+'　發展 '+fmt(v(b).score)+'　卸貨 '+fmt(v(b).delivered)+'</p>'+
        (b===a.rows[0]?'<p>同地圖、同起點、同三位對手。</p>':'<p>相對原版　發展 '+change(b,'score')+'　淨收入 '+change(b,'net')+'</p>')+
        '</article>'
    }).join('')
    const baseline=v(a.rows[0])
    const reach=v(a.rows[3])
    const diff=key=>reach[key]-baseline[key]
    const enemy=Math.max(...a.rows[3].peers.map(x=>x.score))
    const leader=a.rows[3].peers.find(x=>x.score===enemy)
    $('reachDelta').textContent='T'+fmt(t)+' 的合併版相對原版，外礦採出 '+sign(diff('mined'))+
      '，卸貨 '+sign(diff('delivered'))+'，落地耗損 '+sign(diff('decay'))+
      '，造車支出 '+sign(diff('truck'))+'，戰損造價 '+sign(diff('lost'))+
      '，淨收入 '+sign(diff('net'))+'。'
    $('reachRival').textContent='這局到 T4,000，Reach 相對同場最強的 '+leader.version+
      ' 發展分 '+sign(a.rows[3].pct)+'%。'
    table('reachMoney',['策略','主房採出','外礦採出','卸貨','外房攜帶','礦場落地','耗損','被撿走','撿對方','造車','軍費','戰損','淨收入'],
      a.rows.map(b=>{
        const f=v(b)
        return [b.variant,...[f.local,f.mined,f.delivered,f.transit,f.ground,f.decay,f.taken,f.poached,f.truck,f.military,f.lost,f.net].map(fmt)]
      }))
    table('reachReset',['策略','首次讓位','之後 500 tick 卸貨','全局提早孵化','快速礦工','受襲後新開礦','改動首單'],
      a.rows.map(b=>{
        const z=b.orders[0]
        return [b.variant,b.first?link(b.variant,b.first.t,'T'+fmt(b.first.t)):'—',fmt(b.first?.after),b.early,b.fast,b.shift,
          z?link(b.variant,z[0],'T'+fmt(z[0])+' '+z[1]):'—']
      }))
  }
  const winCount=k=>study.matches.filter(m=>m.rows.some(r=>r[k])).length
  table('reachSeats',['地圖','起點',...study.table.map(t=>t.variant)],study.matches.map(m=>[
    m.seed,'<a data-slot="'+m.index+'" href="#reach/'+m.index+'">'+m.home+'</a>',
    ...m.rows.map(r=>'<strong class="'+(r.won?'gain':'drop')+'">'+sign(r.pct)+'%</strong>')]))
  $('reachCeiling').textContent='每格是相對該局最強對手的發展分差。即使看過結果再選開局，也只有 '+
    winCount('won')+' / '+study.matches.length+' 個起點有版本勝出，能領先兩成的只有 '+winCount('twenty')+
    ' 個。這是本批對局的事後比較，不能當成 AI 的實戰勝率。點起點可回看收入和派工。'
  $('reachSeats').onclick=e=>{
    const a=e.target.closest('a[data-slot]')
    if(!a)return
    e.preventDefault()
    pick.value=a.dataset.slot
    history.replaceState(null,'','#reach/'+pick.value)
    draw()
    pick.scrollIntoView({block:'center'})
  }
  pick.onchange=seek.oninput=draw
  draw()
}
