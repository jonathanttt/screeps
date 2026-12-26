'use strict'
const {test,beforeEach}=require('node:test'),assert=require('node:assert/strict')
const {stage}=require('./buffer')
global.OK=0;global.RESOURCE_ENERGY='energy';global.FIND_DROPPED_RESOURCES=1
const sites=[{field:2,outer:{x:40,y:42},gate:{x:41,y:42}}]
let piles,a,b
function truck(name,x,energy){
 return {name,pos:{x,y:42},room:{name:'home'},memory:{out:!!energy,field:2},
   store:{energy,getFreeCapacity:()=>150-energy},ticksToLive:600,
   drop:()=>OK,pickup:()=>OK}
}
beforeEach(()=>{
 piles=[];global.Memory={};global.Game={rooms:{home:{find:()=>piles}}}
 a=truck('a',40,150);b=truck('b',37,0)
})
test('sender leaves, receiver collects later, no second relay',()=>{
 assert.deepEqual(stage([a,b],sites,'home'),[b])
 assert.equal(Memory.dropped,150)
 a.store.energy=0
 piles.push({resourceType:'energy',amount:148,pos:{x:40,y:42}})
 b.pos.x=39
 assert.deepEqual(stage([a,b],sites,'home'),[a])
 assert.equal(Memory.relayEnergy,148)
 b.store.energy=148;piles=[]
 assert.equal(stage([a,b],sites,'home').length,2)
 assert.equal(Memory.drops,1)
})
test('empty road, unrelated line and occupied tile use direct delivery',()=>{
 for(const t of [truck('c',34,0),{...b,memory:{field:3}}])
  assert.equal(stage([a,t],sites,'home').length,2)
 piles.push({resourceType:'energy',amount:5,pos:a.pos})
 assert.equal(stage([a,b],sites,'home').length,2)
 assert(!Memory.drops)
})
