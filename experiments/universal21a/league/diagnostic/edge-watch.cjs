'use strict'
// Called only on the tick immediately after a loaded entry. A repeat at
// t+2 is a maximum-frequency ping-pong over the same room boundary.
function watch(){
  const trucks=new Map(),tiles=new Map()
  const count={observed:0,held:0,recalled:0,returning:0,repeat:0,unchanged:0}
  function bounce(c,m,now,prior,policy){
    const v=trucks.get(c._id)||{last:0,total:0,run:0,max:0}
    const consecutive=now===v.last+2&&prior.room===v.home&&c.room===v.other&&v.last!==0
    v.home=prior.room;v.other=c.room
    v.last=now;v.total++
    v.run=consecutive?v.run+1:1
    v.max=Math.max(v.max,v.run)
    trucks.set(c._id,v)
    const key=prior.x+','+prior.y
    tiles.set(key,(tiles.get(key)||0)+1)
    count.observed++
    if(consecutive)count.repeat++
    if(m.heldAt===now)count.held++
    if(policy==='recall')count.recalled++
    if(m.returning)count.returning++
    if(c.store.energy===prior.qty)count.unchanged++
  }
  function report(){
    const values=[...trucks.values()]
    return {...count,units:values.length,longest:Math.max(0,...values.map(x=>x.max)),
      mostByOne:Math.max(0,...values.map(x=>x.total)),tiles:[...tiles].sort((a,b)=>b[1]-a[1]).slice(0,5)}
  }
  return {bounce,report}
}
module.exports={watch}
