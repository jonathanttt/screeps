'use strict'
const {prepare:base}=require('../v13/plan.cjs')
const variants=['v14','v14b']
function prepare(seed,mode='open',variant='v14'){
  if(!variants.includes(variant))throw Error('Unknown variant '+variant)
  const g=base(seed,mode,'v13range')
  for(const [i,bot] of g.modules.entries()){
    const p=g.players[i]
    // Keep V13range's long-route 650 threshold, but reserve individual
    // refill destinations from the start instead of waiting for a stall.
    if(p.steps[4]>25){
      const start=bot.adaptive.indexOf('        if(Memory.forceDelivery){')
      const end=bot.adaptive.indexOf('      }else{\n        const n=Math.min(need,cargo)',start)
      if(start<0||end<start)throw Error('V13 delivery source changed')
      bot.adaptive=bot.adaptive.slice(0,start)+`        const shipment=require('delivery').dispatch(tr,sp,go,usedExt,need)
        if(shipment){
          need-=shipment.amount
          if(shipment.empty)travel(tr,f.bay,f)
          continue
        }
`+bot.adaptive.slice(end)
    }
    require('./relay_fleet/install.cjs').install(bot,p)
    if(variant==='v14b'&&p.steps[4]>25){
      const patch=(src,a,b)=>{
        if(src.split(a).length!==2)throw Error('Backlog hook changed')
        return src.replace(a,()=>b)
      }
      bot.backlog=require('fs').readFileSync(require.resolve('./relay_fleet/backlog.js'),'utf8').replaceAll('\r\n','\n')
      bot.adaptive=patch(bot.adaptive,"if(modern)require('fleet').observe(flows,trucks)",`if(modern){
    require('fleet').observe(flows,trucks)
    require('backlog').observe(Memory.fleet14,flows,piles)
  }`)
      bot.fleet=patch(bot.fleet,'  row.goal=target\n  return target',
          "  row.goal=require('backlog').goal(row,f,base,target,rate)\n  return row.goal")
    }
    require('./starvation/starvation.cjs').install(bot)
    require('./remote_roi/remote-roi.cjs').apply(bot)
  }
  return g
}
module.exports={variants,prepare}
