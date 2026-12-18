'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
function install(bot) {
  function replace(needle,replacement) {
    assert.equal(bot.adaptive.split(needle).length,2,'V14 starvation hook: '+needle)
    bot.adaptive=bot.adaptive.replace(needle,()=>replacement)
  }
  bot.starvation=fs.readFileSync(path.join(__dirname,'starvation.js'),'utf8').replaceAll('\r\n','\n')
  replace('  const assigned=bays.map((p,i)=>',`  const forecast=require('starvation').plan({workers,trucks,bays,seats,stores,controller})
  const assigned=bays.map((p,i)=>`)
  replace('    if (need>0 && cargo) {',`    if (need>0 && cargo && !forecast.urgent(tr,sp)) {
      forecast.divert(tr)`)
  const selection=`    const available=bays.map((p,i)=>i).filter(i=>workers.some(u=>seats[u.memory.slot].bay===i))
    if (!available.length) { go(tr,base,2); continue }
    if (!available.includes(m.dock)) m.dock=available.sort(by(i=>assigned[i]+dist(tr.pos,bays[i])*2))[0]`
  replace(selection,`    if(forecast.enabled) {
      m.dock=forecast.assign(tr)
      if(m.dock===undefined) {go(tr,base,2);continue}
    } else {
${selection}
    }`)
  replace('    assigned[m.dock]+=cargo',`    assigned[m.dock]+=cargo
    if(forecast.unload(tr,dock)){travel(tr,f.bay,f);continue}`)
  // Once a bay can receive the full load, drop before making piecemeal
  // transfers. Workers can still take urgent energy from passing trucks.
  replace('u.pos.inRangeTo(controller,3) && u.store.getFreeCapacity(E)>=14',
    'u.pos.inRangeTo(controller,3) && u.store.getFreeCapacity(E)>=14 && (!forecast.enabled || u.store[E]<=u.getActiveBodyparts(WORK)*2)')
  return bot
}
module.exports={install}
