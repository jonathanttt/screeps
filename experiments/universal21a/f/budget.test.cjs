'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {create}=require('./budget.cjs')
function setup(){
 Object.assign(global,{CARRY:'carry',CARRY_CAPACITY:50,OK:0,BODYPART_COST:{carry:50,move:50,work:100},
   Game:{time:0,getObjectById:()=>({energy:3000-Game.time*3})},
   Memory:{v13e:{},v13eStatus:{decision:{mode:'expand'}}}})
 const b=create()
 b.begin({room:{energyAvailable:600}},[])
 return b
}
const line={source:{id:'a'},capacity:600,goal:700,trucks:4,cycle:130}
const car=['carry','move','carry','move','carry','move']
test('a primary vehicle cannot starve a domestic production gap',()=>{
 const b=setup()
 b.offer({role:'rm'},['work'],null,()=>assert.fail())
 assert(b.local(['work'],'m'))
 b.paid(['work'],'m');b.finish()
 assert.equal(Memory.v13eStatus.budget.winner,'m')
})
test('exactly one birth, no second commit after successful arbitration',()=>{
 const b=setup()
 let n=0
 b.offer({role:'rc'},car,{...line,capacity:0},()=>{n++;return OK})
 assert(!b.local(car,'b'))
 b.finish()
 assert.equal(n,1)
 assert.equal(Memory.v13eStatus.budget.cost,300)
})
test('600 tick payback excludes energy already delivered and resets after lost vision',()=>{
 for(const delivery of [0,3]){
   const b=setup()
   for(Game.time=0;Game.time<=600;Game.time++){
     b.credit('a',delivery)
     b.watch(line)
   }
   let paid=0
   b.offer({role:'rc',line:'a'},car,line,()=>{paid++;return OK})
   b.finish()
   assert.equal(paid,delivery?0:1)
   assert.equal(Memory.v13eStatus.budget.benefit,delivery?0:600)
   Game.getObjectById=()=>null
   b.watch(line)
   assert.equal(Memory.v13e.payback.a,undefined)
 }
})
test('F code identical in peaceful and targeted rounds; E comparator stays untouched',()=>{
 const {match,seeds}=require('./match.cjs')
 for(const [i,seed] of seeds.entries()){
   const f=match(seed,i,'F'),k=f.candidate
   const e=match(seed,i,'E')
   assert.notEqual(e.players[k].hash,f.players[k].hash)
   for(const v of 'PTHV'){
     const r=match(seed,i,v)
     assert.equal(r.players[k].hash,f.players[k].hash)
     assert.equal(r.power,'HV'.includes(v)?3:1)
     assert.equal(r.players[r.victim].version,'TV'.includes(v)?'V10':'V21.A')
     const j=r.players.findIndex(p=>p.version==='V10')
     assert.equal(r.players[j].hash,f.players[j].hash)
   }
 }
})
