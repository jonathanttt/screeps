'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {match,hash}=require('./match.cjs')
const draw=require('./draw.json')
const prior=require('../l/protocol.json').maps
const dest=path.join(__dirname,'protocol.json')
assert(!fs.existsSync(dest),'protocol is locked')
assert.equal(new Set(draw.seeds).size,10)
const maps=draw.seeds.map((seed,n)=>{
 const rotation=n%3
 const r=match(seed,rotation,'N')
 return {seed,rotation,batch:1,terrain:hash(r.world.terrain),programs:r.modules.map(hash),
   starts:r.players.map(p=>[p.version,p.room,p.spawn])}
})
assert.equal(new Set(maps.map(m=>m.terrain)).size,10)
assert(maps.every(m=>prior.every(p=>m.terrain!==p.terrain&&m.seed!==p.seed)))
const protocol={...draw,locked:new Date(),maps,engine:require('@screeps/engine/package.json').version,
 labels:{'V21.A':'V21.N',V10:'V10','V18.C':'Counter+'},condition:'5*N >= 6*V10 && N > Counter+',
 parent:'16a8c53',roles:'N and Counter+ use current visibility, not injected routes. V10 unchanged. Rotating seats on fresh worlds.'}
fs.writeFileSync(dest,JSON.stringify(protocol,null,2)+'\n',{flag:'wx'})
console.log(hash(protocol))
