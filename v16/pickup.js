'use strict'
// A replay diagnostic. This never supplies a path to the policy or the engine.
function pickupRoute(r,frame,view) {
  const {room:j,side,x:cx,y:cy}=view
  const room=frame.rooms[j]
  const range=(x,y)=>Math.max(Math.abs(x-cx),Math.abs(y-cy))
  const piles=room.piles.filter(([x,y])=>range(x,y)<=1)
  const stock=piles.reduce((n,p)=>n+p[2],0)
  if(!stock)return {stock}
  const rank=([,x,y])=>20*range(x,y)+Math.abs(x-cx)+Math.abs(y-cy)
  const truck=room.dots.filter(([role,x,y,energy,i])=>role===1&&i===side&&!energy&&range(x,y)<=7)
    .sort((a,b)=>rank(a)-rank(b))[0]
  if(!truck)return {stock}
  const [,x0,y0]=truck
  const origin=[x0,y0]
  const key=(x,y)=>x+50*y
  const blocked=new Set([...r.coords[j],r.controllers[j],...r.players.filter(p=>p.room===j).map(p=>p.spawn),
    ...room.structures.filter(([, ,type])=>type==='extension')].map(([x,y])=>key(x,y)))
  const seen=new Int16Array(2500).fill(-1)
  const q=[key(x0,y0)]
  seen[q[0]]=q[0]
  for(const pos of q){
    const x=pos%50,y=Math.floor(pos/50)
    if(piles.some(([a,b])=>Math.max(Math.abs(a-x),Math.abs(b-y))<=1)){
      const path=[]
      for(let p=pos;;p=seen[p]){
        path.push([p%50,Math.floor(p/50)])
        if(p===q[0])break
      }
      return {stock,origin,path:path.reverse()}
    }
    for(let u=x-1;u<=x+1;u++)for(let v=y-1;v<=y+1;v++){
      const k=key(u,v)
      if(u<=0||v<=0||u>=49||v>=49||seen[k]>=0||blocked.has(k)||(r.terrain[j][k]&1))continue
      seen[k]=pos;q.push(k)
    }
  }
  return {stock,origin}
}

function pickupOverlay(r,frame,view,show){
  const el=r.el.querySelector('.pickup')
  el.hidden=!show||view.kind!=='mine'
  if(el.hidden)return
  const {stock,origin,path}=pickupRoute(r,frame,view)
  const prefix='礦口積貨 '+stock.toLocaleString('en-US')
  if(!origin){
    el.textContent=prefix+(stock?'　七格內沒有己方空車':'')
    return
  }
  el.textContent=prefix+'　空車 ('+origin.join(', ')+') '+(path?'到取貨範圍最少 '+(path.length-1)+' 步':'在房內找不到取貨路徑')
  if(!path)return
  // Match the 15-tile crop of the shared V15 map renderer.
  const off=n=>Math.max(0,Math.min(35,n-7))
  const tile=([x,y])=>[(x-off(view.x)+.5)*60,(y-off(view.y)+.5)*60]
  const g=r.map.getContext('2d')
  g.save()
  g.strokeStyle='#fff5bb';g.lineWidth=4;g.lineCap='round'
  g.beginPath();g.arc(...tile(origin),29,0,2*Math.PI);g.stroke()
  if(path.length>1){
    g.setLineDash([10,10]);g.beginPath()
    g.moveTo(...tile(origin))
    for(const pos of path.slice(1))g.lineTo(...tile(pos))
    g.stroke()
    g.setLineDash([]);g.beginPath();g.arc(...tile(path.at(-1)),11,0,2*Math.PI);g.stroke()
  }
  g.restore()
}
if(typeof module!=='undefined')module.exports={pickupRoute}
