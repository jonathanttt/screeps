'use strict'
// Place loading bays and upgrade seats on the generated terrain. Exclude
// immobile workers from the planned truck aisles and leave a clear entrance.
const range=([x,y],[a,b])=>Math.max(Math.abs(x-a),Math.abs(y-b))
function around([x,y],distance=1){
  const out=[]
  for(let j=y-distance;j<=y+distance;j++)for(let i=x-distance;i<=x+distance;i++)
    if((i!==x||j!==y)&&i>0&&i<49&&j>0&&j<49)out.push([i,j])
  return out
}
function layout(p){
  const tile=([x,y],j=0)=>p.terrain[j][x+50*y]
  const free=(a,j=0)=>tile(a,j)!=='1'&&(j||range(a,p.spawn)>0)
  const ctrl=p.controllers[0]
  const docks=[],occupied=[p.spawn],entry=[]
  const slots=around(ctrl,3).filter(a=>free(a)&&range(a,p.spawn)>1)
  for(let i=0;i<3;i++){
    let best,score=-Infinity
    for(const pos of slots){
      if(range(pos,ctrl)<2||docks.some(d=>range(d.pos,pos)<3)||occupied.some(q=>!range(pos,q)))continue
      const exits=around(pos).filter(a=>free(a)&&range(a,ctrl)>3)
      if(!exits.length)continue
      const seats=slots.filter(a=>range(a,pos)===1&&!occupied.concat(entry).some(q=>!range(a,q)))
      seats.sort((a,b)=>tile(a)-tile(b)||range(a,ctrl)-range(b,ctrl))
      const n=seats.slice(0,5)
      const v=15*n.length+Math.min(3,exits.length)*3-3*tile(pos)-n.reduce((a,b)=>a+Number(tile(b)),0)
        -range(pos,p.spawn)*0.4-0.5*range(pos,i===2?[49,25]:p.coords[0][i])
      if(v>score){score=v;best={pos,seats:n,exit:exits[0]}}
    }
    if(!best||!best.seats.length)break
    docks.push(best)
    occupied.push(best.pos,...best.seats)
    entry.push(best.exit)
  }
  const bays=p.coords.flat().map((point,i)=>{
    const j=+(i>1),goal=j?[0,p.routes[i].find(a=>a[0]===1)[2]]:p.spawn
    const holes=around(point).filter(q=>free(q,j))
    const choices=around(point,2).filter(a=>free(a,j)&&(!j?range(a,p.spawn)>0:true))
    let score=-Infinity,best
    for(const pos of choices){
      const spots=holes.filter(a=>range(a,pos)===1)
      spots.sort((a,b)=>tile(a,j)-tile(b,j)||range(a,goal)-range(b,goal))
      const ends=spots.slice(0,j?2:3)
      const waits=around(pos,2).filter(a=>free(a,j)&&range(a,point)>1&&range(a,goal)<=range(pos,goal)+1)
      const v=ends.length*30-tile(pos,j)*3-ends.reduce((n,a)=>n+Number(tile(a,j)),0)
          -range(pos,goal)+Math.min(5,waits.length)
      if(v>score){score=v;best={pos,spots:ends,waits}}
    }
    // A concave rock formation may have no single loading bay touching
    // three harvest tiles. Never assign a relief worker to a missing tile.
    for(const q of holes){
      if(best.spots.length>=(j?2:3))break
      if(range(q,best.pos)&&!best.spots.includes(q))best.spots.push(q)
    }
    return best
  })
  return {bays,docks}
}
module.exports=layout
