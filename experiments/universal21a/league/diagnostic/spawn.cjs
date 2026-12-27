'use strict'
// Engine-side only. Room status is the balance at the start of the strategy
// tick. Count paid orders once on first observation of a spawning creep.
const assert=require('node:assert/strict')
function blank(){
  return {ticks:0,busy:0,short:0,other:0,bidded:0,overCap:0,orders:0,large:0,max:0,paid:0,roles:{}}
}
// Split the original busy bucket into a paid start and existing work.
// Cash.bid is a shared request (can include construction), not a queue.
// An outstanding fleet deficit is only a candidate, never a confirmed bid.
function audit(){
  return {existing:0,started:0,short:0,unidentified:0,energyOver700:0,bidOver700:0,
    freeBidOver700:0,freeBidShort:0,freeBidFunded:0,freeEnergy800:0,
    truckGap:0,truckGapContested:0,truckGapDue:0,truckGapCapacity:0,
    truckGapShort:0,truckGapReady:0,truckGapReadyBid:0,truckGapReadyPaid:0,
    upgradeGap:0,upgradeThin:0,upgradeShort:0,upgradeReady:0,upgradeQuoted:0,
    largeStarts:0,blockedByPayback:0}
}
function inspect(a,m,active,spawning,order,bid){
  const st=m.v13eStatus,j=m.v21i?.j||{},energy=st.energy
  if(energy>700)a.energyOver700++
  if(bid>700)a.bidOver700++
  if(order?.cost>700)a.largeStarts++
  if(active&&!order){a.existing++;return}
  if(order)a.started++
  else if(spawning){a.existing++;return}
  else if(bid>energy)a.short++
  else a.unidentified++
  if(bid>700){
    a.freeBidOver700++
    if(bid>energy)a.freeBidShort++
    else a.freeBidFunded++
  }
  if(energy>=800)a.freeEnergy800++
  if(st.budget?.reason==='payback')a.blockedByPayback++
  const lines=(st.remote?.fleetD||[]).filter(l=>l.miners>0&&l.goal-l.capacity>350)
  if(lines.length){
    a.truckGap++
    if(lines.every(l=>l.contested))a.truckGapContested++
    else if(j.due||j.floor)a.truckGapDue++
    else if(st.capacity<800)a.truckGapCapacity++
    else if(energy<800)a.truckGapShort++
    else{
      a.truckGapReady++
      if(bid>700)a.truckGapReadyBid++
      if(order?.kind==='rc'&&order.cost>700)a.truckGapReadyPaid++
    }
  }
  const h=st.homeBudget
  if(h?.target-h?.work>=6){
    a.upgradeGap++
    if(h.work<12)a.upgradeThin++
    else if(energy<800)a.upgradeShort++
    else a.upgradeReady++
    if(['u','w'].includes(h.next)&&h.cost>700)a.upgradeQuoted++
  }
}
function tracker(){
  const low=blank(),high=blank(),above700=audit()
  let previousBusy=false,firstHigh=null
  function step(tick,m,spawning,order){
    const st=m.v13eStatus,cash=m.v21i?.cash
    assert(Number.isFinite(st.energy)&&Number.isFinite(st.capacity))
    const out=st.capacity>700?high:low
    if(out===high)firstHigh??=tick
    out.ticks++
    const bid=cash?.tick===st.tick?cash.bid:0
    if(out===high)inspect(above700,m,previousBusy,spawning,order,bid)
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
    assert.equal(above700.existing+above700.started+above700.short+above700.unidentified,high.ticks)
    return {low,high,firstHigh,above700}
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
