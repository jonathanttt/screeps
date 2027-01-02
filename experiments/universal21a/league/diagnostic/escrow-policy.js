'use strict'
// An OK from spawnCreep records an intent. The processor can still reject
// the purchase after a builder takes energy out of the same room bank.
// Cancel only this tick's conflicting builder withdrawal and its trip.
// Compatible top-ups, emergency transfers and prior ticks are untouched.
module.exports=function settle(sp,body,now,state,creeps,cost,ok){
  if(!state||state.paid!==now||!state.take)return
  const {name,amount}=state.take
  const bill=body.reduce((s,p)=>s+cost[p],0)
  const energy=sp.room.energyAvailable
  if(!(energy>=bill&&energy-amount<bill))return
  const c=creeps[name]
  if(!c||c.room.name!==sp.room.name||c.cancelOrder('withdraw')!==ok)return
  c.cancelOrder('move')
  state.heldAt=now
  return {bill,energy,amount}
}
