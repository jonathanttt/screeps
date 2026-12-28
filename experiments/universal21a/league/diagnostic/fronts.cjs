'use strict'
// For offline validation on our 4 x 4 fixtures only. A real player cannot
// infer the absence of rival homes from an unscouted room.
const assert=require('node:assert/strict')
function exits(key){
  const [,x,y]=/^W([1-4])N([1-4])$/.exec(key)
  return [[1,0],[0,1],[-1,0],[0,-1]].map(([p,q])=>[+x+p,+y+q])
    .filter(a=>a.every(v=>v>0&&v<=4)).map(([p,q])=>'W'+p+'N'+q)
}
function evaluate(map){
  const homes=map.seats.map(s=>s.room)
  assert.equal(new Set(homes).size,4)
  const fronts=homes.map(exits)
  const seats=map.seats.map((s,i)=>{
    const sides=fronts[i]
    assert(!sides.some(v=>homes.includes(v)))
    const solo=sides.filter(v=>fronts.filter(a=>a.includes(v)).length===1)
    return {room:s.room,neighbors:sides.length,solo,selected:sides.length===3&&solo.length>0,
      growth:s.growth,delivered:s.delivered}
  })
  const best=Math.max(...seats.map(r=>r.growth))
  const pick=seats.filter(r=>r.selected)
  // Tie among qualifying positions is resolved uniformly, not by score.
  const value=pick.length?pick.reduce((s,r)=>s+r.growth,0)/pick.length:null
  const random=seats.reduce((s,r)=>s+r.growth,0)/4
  const winners=seats.filter(r=>r.growth===best)
  return {seed:map.seed,seats,best,random,value,choices:pick.length,
    hit:pick.some(r=>r.growth===best),chance:pick.length?pick.filter(r=>r.growth===best).length/pick.length:0,
    baseline:winners.length/4}
}
function summarize(maps){
  const data=maps.map(evaluate),eligible=data.filter(r=>r.choices)
  const mean=(rs,f)=>rs.reduce((s,r)=>s+f(r),0)/rs.length
  return {maps:data.length,eligible:eligible.length,hit:data.filter(r=>r.hit).length,
    random:mean(data,r=>r.baseline),chance:mean(data,r=>r.choices?r.chance:r.baseline),
    lift:mean(data,r=>r.choices?r.value/r.random-1:0),data}
}
module.exports={exits,evaluate,summarize}
if(require.main===module){
  for(const group of [['expansion','growth','reinvest','joint','captain'],...process.argv.slice(2).map(k=>[k])]){
    const {data,...total}=summarize(group.flatMap(n=>require('./'+n+'-seats.json')))
    console.log(group,total)
    for(const r of data)console.log(r.seed,r.choices,r.hit)
  }
}
