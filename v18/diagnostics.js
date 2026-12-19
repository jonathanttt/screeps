'use strict'
// Only complete 50-tick intervals between RCL3 and first RCL5 (or timeout).
// A positive spending delta includes both expansion and replacement spawns.
function diagnose18(r,i){
  const p=r.players[i],m=p.milestones
  const samples=r.frames.filter(f=>f.tick%50===0&&f.tick>=m.rcl3&&f.tick<=(m.rcl5??r.end))
  const lanes=r.coords[p.target].map(()=>({piles:0,cars:0}))
  let periods=0,dry=0,upgrades=0,workers=0,stalls=0,haul=0,remote=0
  for(let k=1;k<samples.length;k++){
    const f=samples[k],a=samples[k-1].scores[i],b=f.scores[i],room=f.rooms[p.target]
    const near=(x,y,xy,d)=>Math.max(Math.abs(x-xy[0]),Math.abs(y-xy[1]))<=d
    haul+=b.returned-a.returned
    remote+=b.remoteHarvest-a.remoteHarvest
    for(const [j,xy] of r.coords[p.target].entries()){
      for(const [x,y,n] of room.piles)if(near(x,y,xy,1))lanes[j].piles+=n
      for(const [role,x,y,n,id] of room.dots)if(role===1&&id===i&&!n&&near(x,y,xy,3))lanes[j].cars++
    }
    if(b.spent===a.spent)continue
    periods++
    if(b.upgrades===a.upgrades)stalls++
    upgrades+=b.upgrades-a.upgrades
    for(const [role,x,y,n,id] of f.rooms[p.room].dots)
      if(role===3&&id===i&&near(x,y,r.controllers[p.room],3)){
        workers++
        if(!n)dry++
      }
  }
  const ratio=(x,y)=>y?+(x/y).toFixed(4):null
  const count=Math.max(0,samples.length-1)
  return {intervals:count,remote:ratio(remote,50*count),haul:ratio(haul,50*count),
    lanes:lanes.map(l=>({piles:ratio(l.piles,count),cars:ratio(l.cars,count)})),
    spawnIntervals:periods,stalls,emptyPct:ratio(100*dry,workers),upgrade:ratio(upgrades,50*periods)}
}
if(typeof module!=='undefined')module.exports={diagnose18}
