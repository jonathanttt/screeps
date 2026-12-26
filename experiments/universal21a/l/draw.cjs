'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {match,hash}=require('./match.cjs')
const assert=require('node:assert/strict')
process.chdir(__dirname)
const file='protocol.json'
assert(!fs.existsSync(file),'draw is locked')
const draw='draw.json'
if(!fs.existsSync(draw)){
 const seeds=new Set()
 while(seeds.size<20)seeds.add(crypto.randomInt(10000000,100000000))
 fs.writeFileSync(draw,JSON.stringify({drawn:new Date(),seeds:[...seeds]},null,2)+'\n',{flag:'wx'})
}
const {drawn,seeds}=require('./draw.json')
assert.equal(seeds.length,20)
const maps=seeds.map((seed,n)=>{
 const rotation=n%3
 const r=match(seed,rotation,'L')
 return {batch:1+Math.floor(n/10),seed,rotation,terrain:hash(r.world.terrain),
   programs:r.players.map(p=>p.hash),starts:r.players.map(p=>[p.version,p.room,p.spawn])}
})
assert.equal(new Set(maps.map(m=>m.terrain)).size,20)
const protocol={drawn,locked:new Date(),maps,engine:require('@screeps/engine/package.json').version,ticks:20000,
 labels:{'V21.A':'Block','V10':'V10','V18.C':'Counter'},condition:'5*Block >= 6*V10 && Block > Counter',
 roles:'Original V10, frozen Block and Counter on identical economy; cyclically rotate seats by draw index',
 units:'G = upgrades + liquid + (creepValue + spawningValue + builtValue)/2',parent:'4feedf7'}
fs.writeFileSync(file,JSON.stringify(protocol,null,2)+'\n',{flag:'wx'})
console.log(seeds,hash(protocol))
