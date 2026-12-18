'use strict'
const fs=require('node:fs')
const assert=require('node:assert/strict')
const empire=require(process.env.TRI_BASE||'../../../../tri-base/experiments/economy/tri/empire/world.cjs')
const seed=11989
function edit(s,before,after){
  assert.equal(s.split(before).length,2,'V15 tri hook changed: '+before)
  return s.replace(before,()=>after)
}
function prepare(variant){
  assert(['single','expand'].includes(variant))
  const game=empire.prepare(seed)
  const tri=game.players[1],legacy=game.modules[1]
  const economic=require('../../v14/plan.cjs').prepare(seed,'open','v14b')
  const p=economic.players[1],bot=economic.modules[1]
  assert.equal(tri.order[0],8)
  assert.deepEqual(tri.spawn,p.spawn)
  assert(tri.targets.includes(p.target))
  // The third home replaces room 2 on the map. Do not pass stale terrain to
  // the unchanged V15 economic plan, including any intermediate rooms.
  for(const name of p.routeRooms){
    const j=game.world.rooms.indexOf(name)
    assert(j>=0 && j!==2)
    for(const k of ['terrain','controllers','coords'])
      assert.deepEqual(game.world[k][j],economic.world[k][j])
  }
  require('../evac/install.cjs').install(bot,p)
  require('../budget/install.cjs').install(bot,p)
  // Keep two different route indices. In V15 index 4 is the home controller,
  // in the campaign index 4 is a mine. No multi-room arrays go into V15 ROI.
  const {rooms,order,controllers,fieldGates,costs,terrain}=tri
  const campaign={rooms,order,controllers,fieldGates,costs,terrain,
    primary:order.indexOf(p.target),expand:variant==='expand'}
  assert(campaign.primary>0)
  bot.cityPlan='module.exports='+JSON.stringify(campaign)
  bot.cityTransit=edit(legacy.transit,"require('plan')","require('cityPlan')")
  bot.city=fs.readFileSync(require.resolve('./city.js'),'utf8').replaceAll('\r\n','\n')
  // Both arms see the same type of alarm. It depends only on actual sight.
  bot.evac=edit(bot.evac,'Boolean(Game.flags && Game.flags.OffsiteAlert)',
    "Boolean(Game.flags && Game.flags.OffsiteAlert)||require('city').alarm()")
  bot.evac=edit(bot.evac,'!c.spawning && c.room.name!==sp.room.name',
    '!c.spawning && !c.memory.mission && c.room.name!==sp.room.name')
  bot.adaptive=edit(bot.adaptive,'  const order=infra.run({sp,crew,P,home,remote,intel})',
    "  const regular=infra.run({sp,crew,P,home,remote,intel})\n"+
    "  const mission=require('city').run(sp,crew)\n"+
    "  const order=mission||regular")
  game.players[1]={...tri,policy:'v15-'+variant,target:p.target}
  game.modules[1]=bot
  return game
}
module.exports={prepare}
