'use strict'
function renderSettlement(data){
  const {rows,table:stats,map}=data
  const names={pair:'定點分工',remote:'保持外採',flex:'通用工'}
  const sel=$('townMode'),range=$('townSeek'),canvas=$('townMap'),ctx=canvas.getContext('2d')
  const text={claim:'前往控制器',travel:'跨房',build:'建造中',upgrade:'升級中',unsafe:'避戰',foreign:'撤退',gcl:'控制權不足'}
  const paint=(f,r,ctx=canvas.getContext('2d'))=>{
    ctx.fillStyle='#11252e';ctx.fillRect(0,0,600,600)
    for(let j=0;j<2500;j++){
      const code=+map.terrain[j],x=j%50*12,y=Math.floor(j/50)*12
      ctx.fillStyle=code&1?'#061319':code&2?'#304639':'#16313b'
      ctx.fillRect(x,y,11.6,11.6)
    }
    ctx.lineWidth=4;ctx.strokeStyle='#859396'
    for(const [x,y] of map.roads){
      for(const [a,b] of map.roads)if(Math.max(Math.abs(a-x),Math.abs(b-y))===1){
        ctx.beginPath();ctx.moveTo(x*12+6,y*12+6);ctx.lineTo(a*12+6,b*12+6);ctx.stroke()
      }
    }
    function mark([x,y],color,label,round=false){
      const a=x*12+6,b=y*12+6
      ctx.beginPath()
      if(round)ctx.arc(a,b,5.5,0,Math.PI*2)
      else ctx.rect(a-6,b-6,12,12)
      ctx.fillStyle=color;ctx.fill()
      ctx.strokeStyle='#031418';ctx.lineWidth=1.6;ctx.stroke()
      if(!label)return
      ctx.font='bold 15px system-ui'
      const w=ctx.measureText(label).width
      ctx.fillStyle='#08171ee6';ctx.fillRect(a-w-22,b-10,w+10,21)
      ctx.fillStyle=color;ctx.fillText(label,a-w-17,b+6)
    }
    for(const key of ['northSource','southSource','controller','L']){
      const c=route.remote[key]
      mark(c.xy,key==='controller'?'#d4a3ff':key==='L'?'#89efbc':'#ffd369',({northSource:'近礦',southSource:'遠礦',controller:'控制器',L:'L'})[key])
    }
    if(r.first.site&&f.tick>=r.first.site)mark(route.candidate.xy,'#72ffde',f.progress===15000?'Spawn':'工地')
    for(const [job,,x,y] of f.locals||[])mark([x,y],{truck:'#5dbeff',drill:'#ff9745',use:'#df9fff'}[job],null,true)
    for(const [slot,room,x,y] of f.live)if(room==='E53N16')mark([x,y],slot==='c'?'#fff':r.plan.mode==='flex'?'#ee9fff':slot<2?'#ff9745':'#5dbeff',null,true)
  }
  function render(){
    const r=rows.find(r=>r.plan.mode===sel.value),f=r.frames[+range.value]
    const d=f.upgrades+f.southUp-rows[0].frames[+range.value].upgrades
    $('townClock').textContent='T'+fmt(f.tick)+'  ·  '+(text[f.phase]||'外採')
    $('townDetail').textContent='南房 Spawn '+fmt(f.progress)+' / 15,000　開城孵化 '+fmt(f.project)+'　主房庫存 '+fmt(f.cash)+'　兩房升級合計相對外採 '+(d>0?'+':'')+fmt(d)
    paint(f,r)
  }
  table('townEnd',['策略','取得控制權','完工','建造進度','開城孵化','主房升級','南方升級','升級差','庫存差'],stats.map(x=>[
    names[x.mode],fmt(x.claim),fmt(x.built),fmt(x.progress),fmt(x.project),fmt(x.upgrades),fmt(x.southUp),fmt(x.upgradeDelta),fmt(x.stockDelta)]))
  sel.onchange=range.oninput=render
  range.max=rows[0].frames.length-1
  range.value=20
  render()
  return paint
}
const townPaint=renderSettlement(snapshot.settlement)
if(snapshot.endurance?.step){
  const a=snapshot.endurance,b=a.step
  $('endurance').hidden=false
  const g=snapshot.growth
  if(!g)$('capacity').querySelector('[value="growth"]').remove()
  else $('growthIntro').textContent='動態組先看試採實收、庫存、威脅和 GCL，再評估開城。新城有穩定人手後，每 250 tick 檢查多蓋一座 Extension 的收益。沒有空缺的對照局跑到 T'+fmt(g.noSlot.tick)+'，南線已交回 '+fmt(g.noSlot.receipts)+'，開城支出 '+fmt(g.noSlot.project)+'。'
  const rows=[a.table[0],a.table[1],b.table[1],...(g?[g.table[1]]:[])]
  table('sustain',['方案','主房升級','南房升級','合計','升級差','庫存差','首座 Extension'],rows.map((x,i)=>[
    ['只外採','300','350 目標','依收益決定'][i],fmt(x.upgrades),fmt(x.southUp),fmt(x.upgrades+x.southUp),fmt(x.upgradeDelta),fmt(x.stockDelta),fmt(x.extension)]))
  const gain=b.table[1].upgradeDelta-a.table[1].upgradeDelta
  $('sustainNote').textContent='T8,000 的加蓋組比維持 300 容量'+(gain<0?'少':'多')+'升 '+fmt(Math.abs(gain))+' 點。新城交回給主房的能源與本地消耗分開計算。'
  function renewal(){
    const side=({base:a,step:b,growth:g})[$('capacity').value],f=side.curves[+$('renewSeek').value],r=side.table[1]
    const why={parent:'優先處理母城安全',vision:'等候視野',foreign:'外房已有其他勢力',danger:'避開威脅',reserve:'保留母城能源',limit:'已到投入上限',gcl:'沒有空餘房間名額',trial:'先試採',receipts:'等候可驗證的交貨',startup:'等待開城儲備',layout:'目前格位不適用',payback:'預估無法回本',surplus:'預估有盈餘',finish:'支援施工',built:'改由新城接班',capacity:'尚未達等級或已擴建',sample:'收集升級速度',staff:'等待常駐人手',safety:'確保新城安全'}
    $('renewWhy').hidden=!f.policy
    if(f.policy)$('renewWhy').textContent=(why[f.policy.why]||f.policy.why)+(f.policy.extend?'。擴建判斷為「'+(f.policy.extend==='finish'?'繼續施工':why[f.policy.extend]||f.policy.extend)+'」。':'。')+(f.tick>=r.proof&&g.forecast?' 開城時預估約 '+fmt(g.forecast.breakEven)+' tick 收回成本，超出本次觀測期。':'')
    $('renewClock').textContent='T'+fmt(f.tick)+'　新城單位 '+f.crew
    $('renewSummary').textContent='兩房升級 '+fmt(f.combined)+'，比外採'+(f.delta>=0?'多':'少')+fmt(Math.abs(f.delta))+'。南方採出 '+fmt(f.south)+'，當地孵化花費 '+fmt(f.spent)+'，南方升級 '+fmt(f.local)+'。'
    $('renewTest').textContent='終局'+(side.evidence?'通過':'未通過')+'初步自給檢查。最後 1,500 tick 採出 '+fmt(side.lastLife.harvest)+'，升級 '+fmt(side.lastLife.upgrades)+'，當地孵化花費 '+fmt(side.lastLife.spawn)+'。'
    townPaint({...f,locals:f.live,live:f.visitors},{plan:{mode:'pair'},first:r},$('renewMap').getContext('2d'))
  }
  $('renewSeek').oninput=$('capacity').onchange=renewal
  renewal()
}
if(snapshot.first&&snapshot.second){
  const legs=[snapshot.first,snapshot.second]
  $('guest').hidden=false
  $('leg').replaceChildren(...legs.map((x,i)=>new Option('Greed 在 '+x.players[0].home,i)))
  function versus(){
    const w=+$('weight').value*2,match=legs[+$('leg').value]
    table('head',['起點','玩家','RCL','發展分','升級','外房使用','資產估值','平均 CPU'],legs.flatMap(x=>x.players.map(y=>[
      y.home,y.name,y.rcl,fmt(y.scores[w]),fmt(y.upgrades),fmt(y.remoteSpent),fmt(y.assets),fmt(y.cpu.mean)])))
    const p=match.stages[1]
    $('vsNote').textContent='首度同房 T'+fmt(match.contact)+'。'+(p?'首次受擊前的 T'+fmt(p.t)+'，Greed 已升 '+fmt(p.sides[0].upgrades)+' 點，TooAngel 已升 '+fmt(p.sides[1].upgrades)+' 點。':'缺少受擊前取樣。')
    table('vsTable',['段末','Greed 升級','TooAngel 升級','Greed 交貨','TooAngel 交貨','Greed 孵化','TooAngel 孵化'],
      match.windows.map(x=>[fmt(x.tick),...['upgrades','delivered','spawn'].flatMap(k=>x.sides.map(y=>fmt(y[k])))]))
  }
  $('leg').onchange=$('weight').onchange=versus
  versus()
}
