'use strict'
// Project decay to the next truck without adding a new pile or assuming a pickup.
// Batch ticks for which ceil(amount / ENERGY_DECAY) will not change.
function loss(energy,ticks,unit){
  const initial=energy
  while(ticks>0&&energy>0){
    const rate=Math.ceil(energy/unit)
    const steps=Math.min(ticks,Math.ceil((energy-(rate-1)*unit)/rate))
    energy-=steps*rate
    ticks-=steps
  }
  return initial-energy
}
function select(piles,free,horizon,unit){
  let best,volume=0,benefit=-1
  for(const p of piles){
    const load=Math.min(free,p.amount)
    if(!load||load<volume)continue
    const saved=loss(p.amount,horizon,unit)-loss(p.amount-load,horizon,unit)
    if(load>volume||saved>benefit||saved===benefit&&p.amount>best.amount){
      best=p
      volume=load
      benefit=saved
    }
  }
  return best
}
function choose(piles,free){
  if(piles.length<2)return piles[0]
  const drop=select(piles,free,Math.max(5,Math.ceil(free/10)),ENERGY_DECAY)
  const old=piles.reduce((a,b)=>a.amount>=b.amount?a:b)
  if(drop&&drop!==old){
    Memory.sweepChanges=(Memory.sweepChanges||0)+1
  }
  return drop
}
module.exports={loss,select,choose}
