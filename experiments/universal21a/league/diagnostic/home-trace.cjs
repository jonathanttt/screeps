'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
// Read the changes made by the engine in the private, per-game processor
// bootstrap. Never patch an installed dependency or write to a game object.
function attach(library,work,world,players,slot,horizon,reload=false){
  assert.equal(path.resolve(library),path.join(work,'queue.cjs'))
  const out=path.join(work,'room-ledger.jsonl')
  const rooms=Object.fromEntries(players.map(({room:i})=>[world.rooms[i],{mines:world.coords[i],ctrl:world.controllers[i]}]))
  const q=JSON.stringify
  let src=fs.readFileSync(library,'utf8')
  function add(a,b){
    assert.equal(src.split(a).length,2,a)
    src=src.replace(a,()=>b)
  }
  add('function processRoom(roomId,',`const meter=require(${q(__filename)}).recorder(${q(rooms)},${slot},${horizon},${q(out)},${reload})
function processRoom(roomId,`)
  for(const [type,dir,key] of [['energy','energy','object.energy'],['spawn','spawns','object.store.energy']]){
    const test="if (object.type == '"+type+"') "
    const tick="require('./processor/intents/"+dir+"/tick')(object, scope);"
    add(test+tick,test+'{ const before='+key+'; '+tick+' meter.'+type+'(object,before,'+key+'); }')
  }
  const call="require('./processor/intents/creeps/intents')(object, objectIntents, scope);"
  add("if (object.type == 'creep') "+call,`if (object.type == 'creep') {
    const pile=objectIntents.pickup && roomObjects[objectIntents.pickup.id]
    const before=pile && pile.energy
    ${call}
    if (before>0 && pile.type==='energy') meter.pick(pile,before,pile.energy,gameTime,object.name,String(object.user))
  }`)
  const end="driver.config.emit('processRoom', roomId, roomInfo, roomObjects, roomTerrain, gameTime, bulk, bulkUsers, eventLog);"
  add(end,end+'\n        meter.room(roomId,gameTime);')
  new Function('require',src)
  fs.writeFileSync(library,src)
}
function recorder(rooms,slot,horizon,out,reload=false){
  const bins=()=>({mine:0,ctrl:0,other:0})
  const states={}
  for(const name of Object.keys(rooms))states[name]={name,ticks:0,regen:0,loss:bins(),picks:bins(),actions:[]}
  function region(o){
    const {mines,ctrl}=rooms[o.room]
    const near=([x,y],d)=>Math.max(Math.abs(o.x-x),Math.abs(o.y-y))<=d
    return mines.some(p=>near(p,2))?'mine':near(ctrl,4)?'ctrl':'other'
  }
  return {
    energy(o,a,b){
      const s=states[o.room]
      if(!s||o.resourceType&&o.resourceType!=='energy')return
      assert(a>=b&&b>=0)
      s.loss[region(o)]+=a-b
    },
    spawn(o,a,b){
      const s=states[o.room]
      if(s){assert(b===a||b===a+1);s.regen+=b-a}
    },
    pick(o,a,b,t,name,user){
      const s=states[o.room]
      if(!s||o.resourceType&&o.resourceType!=='energy'||b>=a)return
      assert(b>=0)
      const k=region(o)
      s.picks[k]+=a-b
      if(reload&&k==='ctrl')(s.reload||=[]).push([t,name,user,a-b])
      if(k==='mine')s.actions.push([t,name,a-b])
    },
    room(name,t){
      const s=states[name]
      if(!s)return
      assert.equal(t,slot+(++s.ticks))
      if(s.ticks===horizon)fs.appendFileSync(out,JSON.stringify(s)+'\n')
    }
  }
}
function read(work){
  const data=fs.readFileSync(path.join(work,'room-ledger.jsonl'),'utf8').trim().split('\n').map(s=>JSON.parse(s))
  assert.equal(new Set(data.map(r=>r.name)).size,4)
  assert.equal(data.length,4)
  return data
}
module.exports={attach,recorder,read}
