'use strict'
// Engine-side only. Room status is the balance at the start of the strategy
// tick. Count paid orders once on first observation of a spawning creep.
const assert=require('node:assert/strict')
function blank(){
  return {ticks:0,busy:0,short:0,other:0,bidded:0,overCap:0,orders:0,large:0,max:0,paid:0,roles:{}}
}
function tracker(){
  const low=blank(),high=blank()
  let previousBusy=false,firstHigh=null
  function step(tick,m,spawning,order){
    const st=m.v13eStatus,cash=m.v21i?.cash
    assert(Number.isFinite(st.energy)&&Number.isFinite(st.capacity))
    const out=st.capacity>700?high:low
    if(out===high)firstHigh??=tick
    out.ticks++
    const bid=cash?.tick===st.tick?cash.bid:0
    if(bid>0)out.bidded++
    if(bid>st.capacity)out.overCap++
    // Keep a completion tick in the busy class when it began busy.
    // A tick starting a new spawn also counts as busy.
    if(previousBusy||spawning)out.busy++
    else if(bid>st.energy)out.short++
    else out.other++
    if(order){
      const {kind,cost}=order
      const role=out.roles[kind] ||= {orders:0,large:0,paid:0,max:0}
      for(const x of [role,out]){
        x.orders++
        x.large+=Number(cost>700)
        x.max=Math.max(x.max,cost)
        x.paid+=cost
      }
    }
    previousBusy=spawning
  }
  function finish(limit){
    for(const x of [low,high])assert.equal(x.busy+x.short+x.other,x.ticks)
    assert.equal(low.ticks+high.ticks,limit)
    return {low,high,firstHigh}
  }
  return {step,finish}
}
function merge(rows){
  const out=blank()
  for(const row of rows){
    for(const k of Object.keys(out)){
      if(k==='roles')continue
      out[k]=k==='max'?Math.max(out[k],row[k]):out[k]+row[k]
    }
    for(const [role,r] of Object.entries(row.roles)){
      const x=out.roles[role] ||= {orders:0,large:0,paid:0,max:0}
      for(const k of ['orders','large','paid'])x[k]+=r[k]
      x.max=Math.max(x.max,r.max)
    }
  }
  return out
}
module.exports={tracker,merge}
