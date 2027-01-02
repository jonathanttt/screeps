'use strict'
// Forecast one more round trip. A first vehicle can be sent with the
// miner. Finance the second from actual deliveries on that exact line.
function quote(x){
  if(!x.safe||x.cycle<=0||x.cycle>170||x.cars<2||x.local<6||x.charge>400||
    !(x.gain>0)||!x.adjacent||x.contested||!x.miners)return 0
  if(!x.capacity)return 1
  if(!(x.received>=100)||x.age>Math.max(150,x.cycle*1.6)||x.pending||x.trucks!==1||x.local<8)return 0
  const missing=Math.min(5,x.work*2)*x.cycle-x.capacity
  const loads=Math.floor((850-x.cycle)/x.cycle)
  const surplus=Math.min(missing,x.payload)*loads*.85-x.charge
  return surplus>150&&missing>=60?2:0
}
function offer(bids,ctx){
  const match=bids.find(b=>b.line===ctx.id&&b.role==='rc'&&b.reason==='scale')
  if(!match||match.gain<=0)return
  match.rank+=ctx.priority===1?1800:550
  match.relay=ctx.priority
}
module.exports={quote,offer}
