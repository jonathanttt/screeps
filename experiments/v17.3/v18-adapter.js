'use strict'
// Decision-only V18 bridge. No Memory writes, intents, network or deployment.
// V18 supplies the visible room objects and whether another room is protected.
const {plan} = require('./policy.js')
function read(o,type) {
  return {type:type||o.structureType,_id:o.id,x:o.pos.x,y:o.pos.y,
    hits:o.hits,hitsMax:o.hitsMax,body:o.body,spawning:!!o.spawning,
    off:typeof o.isActive==='function'&&!o.isActive(),store:{energy:o.store?.energy||0}}
}
function propose({tick,controller,creeps=[],structures=[],hostiles=[],protectedElsewhere=false}){
  if(!controller?.my||!Number.isSafeInteger(tick))return {activate:false,reason:'invalid-room',shots:[],refill:[]}
  const expiration=t=>t>0?tick+t:null
  const c={...read(controller,'controller'),my:true,user:'home',level:controller.level,
    safeModeAvailable:protectedElsewhere?0:controller.safeModeAvailable,
    safeMode:expiration(controller.safeMode),safeModeCooldown:expiration(controller.safeModeCooldown),
    upgradeBlocked:expiration(controller.upgradeBlocked),downgradeTime:expiration(controller.ticksToDowngrade)}
  if(!c.downgradeTime)c.safeModeAvailable=0
  const friendly=structures.filter(o=>o.my).map(s=>read(s))
  const towers=friendly.filter(s=>s.type==='tower'&&!s.off)
  const assets=friendly.concat(creeps.filter(o=>o.my).map(o=>read(o,'creep')))
  const observed=hostiles.filter(o=>!o.my).map(o=>read(o,'creep'))
  const advice=plan({tick,controller:c,assets,towers,hostiles:observed})
  // 250 is a reserve target for testing, not a guaranteed safe minimum.
  const refill=towers.filter(t=>t.store.energy<250).sort((a,b)=>a.store.energy-b.store.energy)
    .map(t=>({id:t._id,need:250-t.store.energy}))
  return {...advice,refill}
}
module.exports={propose}

