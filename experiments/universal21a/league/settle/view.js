'use strict'
function renderSettlement(data){
  const {rows,table:stats,map}=data
  const names={pair:'定點分工',remote:'保持外採',flex:'通用工'}
  const sel=$('townMode'),range=$('townSeek'),canvas=$('townMap'),ctx=canvas.getContext('2d')
  const text={claim:'前往控制器',travel:'跨房',build:'建造中',upgrade:'升級中',unsafe:'避戰',foreign:'撤退',gcl:'控制權不足'}
  const paint=(f,r)=>{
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
}
if(snapshot.settlement)renderSettlement(snapshot.settlement)
