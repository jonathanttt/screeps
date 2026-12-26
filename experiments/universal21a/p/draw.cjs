'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {match,hash}=require('./match.cjs')
const draw=require('./draw.json')
const prior=require('../o/protocol.json')
const dest=path.join(__dirname,'protocol.json')
assert(!fs.existsSync(dest),'protocol is locked')
assert.deepEqual(draw.seeds,prior.seeds)
assert.equal(draw.ticks,prior.ticks)
assert.equal(draw.G,prior.G)
const maps=prior.maps.map(({seed,rotation,terrain,starts,programs})=>{
 const r=match(seed,rotation,'P')
 assert.equal(hash(r.world.terrain),terrain)
 assert.deepEqual(r.players.map(p=>[p.version,p.room,p.spawn]),starts)
 const code=r.modules.map(hash)
 for(const [j,h] of programs.entries())assert.equal(h!==code[j],j===r.candidate)
 return {seed,rotation,batch:1,terrain,programs:code,starts}
})
assert.equal(new Set(maps.map(m=>m.terrain)).size,10)
const engine=require('@screeps/engine/package.json').version
assert.equal(engine,prior.engine)
const protocol={...draw,locked:new Date(),maps,engine,
 labels:{'V21.A':'V21.P',V10:'V10','V18.C':'Counter+'},condition:'5*P >= 6*V10 && P > Counter+',
 parent:'ccb7ad2',pairedProtocol:hash(prior),roles:'Replayed O maps and seats. Only the candidate changes. Counter+ retaliates. V10 preserves its route plan.'}
fs.writeFileSync(dest,JSON.stringify(protocol,null,2)+'\n',{flag:'wx'})
console.log(hash(protocol))
