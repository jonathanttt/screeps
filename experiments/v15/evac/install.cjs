'use strict'
const fs=require('node:fs')
const assert=require('node:assert/strict')
function install(bot){
  function patch(name,before,after){
    assert.equal(bot[name].split(before).length,2,'Unexpected '+name+' hook '+before)
    bot[name]=bot[name].replace(before,()=>after)
  }
  bot.evac=fs.readFileSync(require.resolve('./evac.js'),'utf8').replaceAll('\r\n','\n')
  patch('adaptive','  const crew=Object.values(Game.creeps)',`  const evac=require('evac')
  evac.begin(sp)
  const crew=Object.values(Game.creeps)`)
  patch('adaptive','  const intel=scout.observe(sp)','  const intel=evac.guard(scout.observe(sp))')
  patch('adaptive','  const mask=dispatch(crew,sp,intel)',`  const mask=dispatch(crew,sp,intel)
  evac.record(mask)`)
  // V14 already handles the return through any transit rooms whenever
  // its dispatch mask is zero. Reuse that route instead of a second pathfinder.
  const retreat='if(c.room.name!==names[0]){go(c,base,2,m.field);continue}'
  patch('adaptive',retreat,retreat+'\n      if(evac.homeDuty(c,sp,home,crew,go))continue')
  patch('scout','exports.needed=crew=>','exports.needed=crew=>!Memory.alert15 && ')
  patch('scout','const returning=waiting(intel)','const returning=Memory.alert15||waiting(intel)')
  patch('infra','for(const c of agents)if(!c.spawning)reserve(c,P,field)',`for(const c of agents)if(!c.spawning){
    if(require('evac').closed())transit.go(c,sp.pos,5,field)
    else reserve(c,P,field)
  }`)
  patch('infra','const contest=invest&&','const contest=!require(\'evac\').closed()&&invest&&')
}
module.exports={install}
