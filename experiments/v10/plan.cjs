'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
function edit(s,from,to){
  assert.equal(s.split(from).length,2,'V9 source drift: '+from)
  return s.replace(from,()=>to)
}
function prepare(seed,mode,variant){
  const game=require('../v9/grid.cjs').prepare(seed,mode)
  const read=k=>fs.readFileSync(path.join(__dirname,k+'.js'),'utf8').replaceAll('\r\n','\n')
  for(const bot of game.modules){
    if(['both','flow'].includes(variant)){
      bot.flow=read('flow')
      bot.transit=edit(bot.transit,'  return c.moveTo(target,{range,maxRooms:',"  if(require('flow').steer(c,target,range,light))return\n  return c.moveTo(target,{range,maxRooms:")
    }
    if(['both','hub'].includes(variant)){
      bot.hub=read('hub')
      bot.adaptive=edit(bot.adaptive,'const E = RESOURCE_ENERGY',`const hub=require('hub')
const hubs=P.routes.map((r,i)=>i===2||i===3?hub.station(r,P.terrain[0]):null)
const E = RESOURCE_ENERGY`)
      bot.adaptive=edit(bot.adaptive,'miners=[], trucks=[]','miners=[]; let trucks=[]')
      bot.adaptive=edit(bot.adaptive,'  const piles=sp.room.find',`  trucks=hub.relay(trucks,hubs,names[0])
  const piles=sp.room.find`)
    }
  }
  return game
}
module.exports={prepare}
