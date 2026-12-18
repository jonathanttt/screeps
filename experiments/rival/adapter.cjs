'use strict'
// Keep the V8 sources in one place. Both users run byte-identical modules.
// Only the owner-relative plan and the spawn / exit coordinates differ.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {generate,plan}=require('../v8/world.cjs')
const names=['W2N2','W1N2']
const mirror=([x,y])=>[49-x,y]
function reflect(w) {
  return {seed:w.seed,exits:w.exits.slice(),
    terrain:w.terrain.slice().reverse().map(t=>t.match(/.{50}/g).map(row=>row.split('').reverse().join('')).join('')),
    controllers:w.controllers.slice().reverse().map(mirror),
    coords:w.coords.slice().reverse().map(m=>m.map(mirror))}
}
function configure(w,side) {
  const choice=plan(side?reflect(w):w,'rush')
  if(side){
    choice.spawn=mirror(choice.spawn)
    choice.routes=choice.routes.map(r=>r.map(([j,x,y])=>[j,49-x,y]))
  }
  const orient=a=>side?a.slice().reverse():a
  const p={...w,...choice,terrain:orient(w.terrain),controllers:orient(w.controllers),coords:orient(w.coords),
    site:'rush',rooms:orient(names),edge:side?0:49,pair:false,remoteSources:1,fleet:1,pioneer:true,upgraders:14}
  assert.deepEqual(choice.routes[0][0],[0,...choice.spawn])
  assert.equal(p.terrain[0][p.spawn[0]+50*p.spawn[1]],'0')
  const closest=p.costs[2]<=p.costs[3]?2:3
  p.gate=choice.routes[closest].find(([i,x])=>i===0 && x===p.edge)[2]
  return p
}
const code=fs.readFileSync(path.join(__dirname,'../v8/adaptive.js'),'utf8')
let strategy=code
function adapt(before,after) {
  assert(strategy.includes(before),'V8 integration point changed: '+before)
  strategy=strategy.replaceAll(before,after)
}
adapt("names = ['W2N2','W1N2']",'names = P.rooms')
adapt('a[1]===49','a[1]===P.edge')
adapt('pt(49,','pt(P.edge,')
adapt('pt(0,P.exits','pt(49-P.edge,P.exits')
adapt('!c.pos.x && c.room.name===names[1]','c.pos.x===49-P.edge && c.room.name===names[1]')
adapt('c.pos.x===49 && c.room.name===names[0]','c.pos.x===P.edge && c.room.name===names[0]')
adapt('c.move(RIGHT)','c.move(P.edge ? RIGHT : LEFT)')
adapt('c.move(LEFT)','c.move(P.edge ? LEFT : RIGHT)')
// The scout owns its own intents. Ask for it after the first truck. Remote
// jobs wait for direct observation and stay disabled on an occupied room.
adapt('const crew=Object.values(Game.creeps)','const crew=Object.values(Game.creeps).filter(c=>!c.memory.scout)')
adapt('const next = roster.find(s=>!occupied.has(s.key))',
  'if (require("scout").needed(crew)) {\n'+
  '    if (!sp.spawning && sp.store[E]>=50) sp.spawnCreep([MOVE],"s-"+P.rooms[0]+"-"+Game.time,{memory:{scout:true}})\n'+
  '    return Math.max(0,50-sp.store[E])\n'+
  '  }\n'+
  '  const next = roster.find(s=>!occupied.has(s.key) && (s.field<2 || (Memory.intel && !Memory.intel.owner)))')
const scout=fs.readFileSync(path.join(__dirname,'scout.js'),'utf8')
const main="const scout=require('scout'), bot=require('adaptive'); module.exports.loop=function(){scout.run();bot.loop()}"
function sharedWorld(w){
  // Preserve the generated neutral room, opening only its eastern exits
  // and their approach. Mirror the entire western home for the eastern home.
  const reflected=reflect(w)
  const centre=w.terrain[1].split('')
  for(const y of w.exits){
    centre[y*50+49]='0'
    for(let dy=-1;dy<=1;dy++)for(const x of [47,48])centre[(y+dy)*50+x]='0'
  }
  return {seed:w.seed,exits:w.exits,
    terrain:[w.terrain[0],centre.join(''),reflected.terrain[1]],
    coords:[w.coords[0],w.coords[1],reflected.coords[1]],
    controllers:[w.controllers[0],w.controllers[1],reflected.controllers[1]]}
}
function prepare(seed,duel=false){
  const w=generate(seed)
  const world=duel?sharedWorld(w):w
  const players=[0,1].map(i=>{
    if(!duel)return configure(w,i)
    // Give the original two-room planner the appropriate adjacent pair.
    // Seal the far-off border during planning only, to prevent wraparound.
    const view={seed,exits:w.exits}
    for(const k of ['terrain','coords','controllers'])view[k]=world[k].slice(i,i+2)
    const map=view.terrain[1-i].split('')
    for(const y of w.exits)map[50*y+(i?0:49)]='1'
    view.terrain[1-i]=map.join('')
    const p=configure(view,i)
    p.rooms=[i?'W0N2':'W2N2','W1N2']
    p.remoteSources=2
    p.terrain[1]=world.terrain[1]
    return p
  })
  return {world,players,modules:players.map(p=>({main,adaptive:strategy,scout,plan:'module.exports='+JSON.stringify(p)}))}
}
module.exports={prepare,names,code}
