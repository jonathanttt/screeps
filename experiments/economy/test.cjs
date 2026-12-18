'use strict'
const assert=require('node:assert/strict')
const test=require('node:test')
const vm=require('node:vm')
const fs=require('node:fs')
const path=require('node:path')
const {prepare,parse,policies}=require('./plan.cjs')
const {build}=require('./runner.cjs')
const {code,render}=require('./page.cjs')
const {prepare:base}=require('../v9/grid.cjs')
test('restrict run names, check instrumentation and browser syntax',()=>{
 for(const mode of policies)assert.deepEqual(parse('11989-'+mode),{seed:11989,mode})
 for(const id of ['../bad','123','11989-X','11989-open/..'])assert.throws(()=>parse(id))
 const src=build()
 assert(src.includes('tick>=50000 && players.every'))
 assert(src.includes('if(idle>=18)'))
 new vm.Script(src)
 new vm.Script(code())
 const html=render({seed:11989,runs:[]})
 assert(html.includes('RCL 5+'))
 assert(!html.includes('src="data.js"'))
})
test('original V9 baselines retain both complete plans and AI modules',()=>{
 for(const mode of ['open','center'])assert.deepEqual(prepare(11989,mode),base(11989,mode))
})
test('same map and AI on both seats, including split routes and return gates',()=>{
 for(const seed of [11989,41019,59366]){
   const orig=base(seed,'center')
   for(const mode of policies.slice(2)){
     const {world,modules,players}=prepare(seed,mode)
     assert.deepEqual(world,orig.world)
     for(const [i,m] of modules.entries()){
       const p=players[i]
       assert.deepEqual(p.spawn,orig.players[i].spawn)
       for(const k of Object.keys(m)){
         if(k!=='plan')assert.equal(m[k],modules[1-i][k])
         new vm.Script(m[k])
       }
       if(mode==='rush'){
         assert.notEqual(m.infra,orig.modules[i].infra)
         assert.notEqual(m.adaptive,orig.modules[i].adaptive)
         assert.equal(m.plan,orig.modules[i].plan)
       }else{
         assert.equal(p.targets[0],4)
         assert.notEqual(p.targets[1],4)
         for(const t of p.targets)assert(p.routeRooms.includes(world.rooms[t]))
         if(mode==='split'){
           for(const [f,j] of [[2,1],[3,2]]){
             assert.equal(p.fieldGates[f].at(-1)[3],p.rooms[j])
             assert(world.coords[p.targets[j-1]].some(point=>point.join()===p.coords[j][f%2].join()))
           }
         }else{
           assert.equal(p.alt.target,p.targets[1])
           assert.equal(p.alt.rooms[0],p.rooms[0])
         }
       }
     }
   }
 }
})
function demo(policy){
 const {players}=prepare(11989,policy)
 const sp={room:{name:players[0].rooms[0],controller:{}},owner:{username:'West'},pos:{}}
 const room={controller:{},find:()=>[{}]}
 const worker={memory:{role:'u'},spawning:false,pos:{inRangeTo:()=>true},store:{energy:0},room:sp.room}
 const Memory={},Game={rooms:{W2N2:room},spawns:{Spawn1:sp},creeps:{a:worker}}
 const scope={Game,Memory,RESOURCE_ENERGY:'energy',FIND_HOSTILE_CREEPS:1,module:{exports:{}},
  require:k=>k==='plan'?players[0]:{loop:()=>k}}
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'decision.js'),'utf8'),scope)
 return {Memory,room,worker,step:t=>{Game.time=t;return scope.module.exports.loop()}}
}
test('avoid responds to contact, dynamic waits for two weak windows and keeps its fallback',()=>{
 const a=demo('avoid')
 assert.equal(a.step(88),'edgeadaptive')
 assert.equal(a.Memory.economy.reason,'contact')
 const d=demo('dynamic')
 for(const t of [500,1000,1500])assert.equal(d.step(t),'adaptive')
 assert.equal(d.step(2000),'edgeadaptive')
 assert.equal(d.Memory.economy.reason,'low-throughput')
 assert.equal(d.step(2500),'edgeadaptive')
 const quiet=demo('dynamic')
 quiet.room.find=()=>[]
 for(const t of [500,1000,1500,2000,2500])assert.equal(quiet.step(t),'adaptive')
 quiet.room.controller.reservation={username:'East'}
 assert.equal(quiet.step(2510),'edgeadaptive')
 assert.equal(quiet.Memory.economy.reason,'blocked')
})
