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
// One evaluation period per room. Count only confirmed economic births,
// and allow time to reach a source and make several deliveries. A successful
// period cannot subsidize bad replacements forever.
function invest(state,room,order){
 const p=room.period||(room.period={at:order.at,paid:0,base:room.back})
 p.paid+=order.cost
 const stop=state.stop
 if(stop&&order.at>=stop.at&&order.at<stop.until&&order.room!==stop.room&&!stop.used){
  stop.used=true
  state.redirects=(state.redirects||0)+1
  state.shifted=(state.shifted||0)+order.cost
  state.shift={at:order.at,from:stop.room,to:order.room,cost:order.cost,role:order.role}
 }
}
function review(state,name,room,now){
 const p=room.period
 if(!p)return
 const paid=p.paid,back=room.back-p.base,age=now-p.at
 if(room.until){
  if(now<room.until&&back<paid)return
  // A late delivery may clear a suspension. Require a new positive bid
  // and fresh sight before the next trial, even after a timed reopening.
  if(state.stop?.room===name)state.stop.until=now
  if(back>=paid)room.strikes=0
  delete room.period
  delete room.until
  return
 }
 const grace=Math.max(430,Math.min(800,3*(room.cycle||150)+50))
 if(age<grace)return
 const dry=back===0&&paid>=600
 const loss=paid>=1000&&back<paid*(age>=1000 ? .75 : .4)
 if(dry||loss){
  room.strikes=Math.min(4,(room.strikes||0)+1)
  room.until=now+Math.ceil(Math.max(750,grace*1.6)*2**(room.strikes-1))
  state.stops=(state.stops||0)+1
  state.stop={at:now,room:name,reason:dry?'dry':'loss',until:room.until,paid,back}
 }else if(age>=1350){
  if(back>=paid)room.strikes=0
  delete room.period
 }
}
module.exports={price,choose,invest,review}
