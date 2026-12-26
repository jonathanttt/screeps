'use strict'
const assert=require('node:assert/strict')
const {locked}=require('../k/block.cjs')
const {hash}=require('../p/match.cjs')
const draw=require('../p/protocol.json')
function match(seed,rotation,variant,limit=70000){
  assert(['O','P','V22'].includes(variant))
  const src=variant==='O'?'o':'p'
  const r=require('../'+src+'/match.cjs').match(seed,rotation,src.toUpperCase())
  const i=r.candidate,ref=draw.maps.find(m=>m.seed===seed)
  if(limit===70000){
    assert(ref&&rotation===ref.rotation,'unregistered map/seat')
    assert.equal(ref.terrain,hash(r.world.terrain))
    assert.deepEqual(ref.starts,r.players.map(p=>[p.version,p.room,p.spawn]))
    const programs=r.modules.map(hash)
    assert.deepEqual(programs,require('../'+src+'/protocol.json').maps.find(m=>m.seed===seed).programs)
    for(const [j,h] of programs.entries())if(j!==i)assert.equal(h,ref.programs[j])
  }else assert(!ref,'short tests use separate seeds')
  if(variant==='V22'){
    const m=require('./bot.cjs').apply(r.modules[i])
    for(const [name,code] of Object.entries(m)){
      assert.equal(typeof code,'string',name)
      for(const room of code.match(/[WE]\d+[NS]\d+/g)||[])assert.equal(room,r.world.rooms[r.players[i].room],name)
    }
    r.modules[i]=m
    r.players[i].hash=hash(m)
    r.remoteHash=hash(locked.flatMap(k=>[m[k],m['he_'+k]]).concat(Object.values(m)))
  }
  return r
}
module.exports={match,hash}
