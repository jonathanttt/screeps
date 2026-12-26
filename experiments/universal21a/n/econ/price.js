'use strict'

// Forecast only additional deliveries in a 1,200-tick generation. A new
// miner must also amortize the first hauler if no spare capacity is en route.
function price({cycle,steps,work,cargo,rate,stock,quality,miner,truck,payload}){
 const productive=Math.max(0,1200-cycle-steps-24)
 const expected=(flow,charge)=>Math.floor(flow*productive*quality)-charge
 const startup=expected(Math.min(rate,payload/cycle),miner+truck)
 const output=Math.min(work*2,rate)
 const scale=expected(Math.max(0,Math.min(payload/cycle,output-cargo/cycle)),truck)
 const missing=expected(Math.min(rate,(cargo||payload)/cycle),miner+(cargo?0:truck))
 const collect=Math.floor(Math.min(stock,payload*Math.floor(productive/cycle))*quality)-truck
 return {startup,scale,missing,collect}
}
function choose(rows,credit){
 return rows.filter(b=>b.gain>0&&b.debit<=credit)
  .sort((a,b)=>b.rank-a.rank||b.gain-a.gain||a.room.localeCompare(b.room))[0]
}
module.exports={price,choose}
