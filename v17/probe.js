'use strict'
// Aggregate a mine view over a fixed interval, never over the event frames.
// A coordinate may be occupied by different trucks in successive observations.
function probePickup(r,view,route){
  const {rcl4,rcl5}=r.players[view.side].milestones
  if(!rcl4)return null
  const counts=new Map()
  let samples=0,total=0,peak=null
  for(const frame of r.frames){
    if(frame.tick%50||frame.tick<=rcl4||frame.tick>(rcl5??r.end))continue
    samples++
    const {stock,origin,path}=route(r,frame,view)
    total+=stock
    if(!origin)continue
    const steps=path?path.length-1:null
    const key=origin.join(',')+'/'+steps
    const row=counts.get(key)??{origin,steps,n:0}
    row.n++
    counts.set(key,row)
    if(!peak||row.n>peak.n)peak=row
  }
  return samples?{samples,meanStock:total/samples,peak}:null
}
if(typeof module!=='undefined')module.exports={probePickup}
