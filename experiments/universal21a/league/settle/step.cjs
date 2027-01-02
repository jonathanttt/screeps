'use strict'
const assert=require('node:assert/strict')
function patch(source){
  function change(s,v){
    assert.equal(source.split(s).length,2,s)
    source=source.replace(s,()=>v)
  }
  change('const need=request(crew,lines)',`const step=require('step')
  const site=step.invest(r,spawn,ready,state)
  const need=step.request(request,crew,lines,r.energyCapacityAvailable)
  const bill=Math.max(300,need?.body.reduce((n,k)=>n+BODYPART_COST[k],0)||0)`)
  change('r.energyAvailable>=300','r.energyAvailable>=bill')
  change('let space=spawn.store.getFreeCapacity(RESOURCE_ENERGY)',`const supply=[spawn,...r.find(FIND_MY_STRUCTURES).filter(o=>o.structureType===STRUCTURE_EXTENSION)]
  const space=new Map(supply.map(o=>[o,o.store.getFreeCapacity(RESOURCE_ENERGY)]))`)
  change('if(!c.pos.inRangeTo(ctrl,3))',`if(site&&m.slot!==0&&ctrl.ticksToDowngrade>1500){
        if(!c.pos.inRangeTo(site,3))walk(c,site,3)
        else if(c.store.energy)c.build(site)
        continue
      }
      if(!c.pos.inRangeTo(ctrl,3))`)
  change('}else if(space>0&&need){',`}else if(need&&r.energyAvailable<bill&&supply.some(o=>space.get(o)>0)){
      const refill=supply.find(o=>space.get(o)>0)`)
  change('if(!c.pos.isNearTo(spawn))walk(c,spawn,1)','if(!c.pos.isNearTo(refill))walk(c,refill,1)')
  change('if(c.transfer(spawn,RESOURCE_ENERGY)===OK)space-=c.store.energy','if(c.transfer(refill,RESOURCE_ENERGY)===OK)space.set(refill,space.get(refill)-c.store.energy)')
  new Function('module','require',source)
  return source
}
module.exports={patch}
