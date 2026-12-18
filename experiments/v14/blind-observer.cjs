'use strict'
// Observers only. Both players still use the frozen modules assembled by plan.cjs.
const assert=require('node:assert/strict')

module.exports=function blind(s,patch,variant,id,ticks){
  const {seed,mode}=require('../v9/cases.cjs').parse(id)
  const lock=require('./'+(process.argv[6]==='--blind'?'blind':'training')+'-seeds.json')
  if(process.argv[6]==='--blind')require('./draw.cjs').check(lock)
  assert((process.argv[6]==='--blind'?lock.variants:require('./plan.cjs').variants).includes(variant)&&lock.seeds.includes(seed))
  assert.equal(mode,lock.mode)
  assert.equal(Number(ticks),lock.limit)
  // A downgrade restores 90% of the preceding level's requirement.
  // GCL retains the full amount spent. Account for the difference on the event tick.
  s=patch(s,'Object.assign(p.stats,{tick,rcl:ctrl.level',`if(ctrl.level<p.stats.rcl){
       assert.equal(p.stats.rcl,ctrl.level+1)
       assert(ctrl.level>0,'Controller lost')
       const cost=C.CONTROLLER_LEVELS[ctrl.level]
       const loss=cost-Math.round(cost*0.9)
       p.stats.downgradeLoss=(p.stats.downgradeLoss||0)+loss
       ;(p.downgrades??=[]).push({tick,level:ctrl.level,loss})
       key=true
     }
     Object.assign(p.stats,{tick,rcl:ctrl.level`)
  s=patch(s,'s.progress+cumulative[s.rcl])','s.progress+cumulative[s.rcl]+(s.downgradeLoss||0))')
  s=patch(s,'tick===500||tick===3000||tick===10000','tick===500||tick===3000||tick%5000===0')
  return s
}
