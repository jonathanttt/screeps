'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {prepare,stations,variants}=require('./plan.cjs')
const dock=require('./dock'),relay=require('./relay')
global.RESOURCE_ENERGY='energy';global.OK=0
global.RoomPosition=class {constructor(x,y,roomName){Object.assign(this,{x,y,roomName})}
  getRangeTo(p){return Math.max(Math.abs(this.x-p.x),Math.abs(this.y-p.y))}
  isNearTo(o){return this.getRangeTo(o.pos)<=1}}
const pos=(x,y=10)=>new RoomPosition(x,y,'home')
function truck(x,n=0){return {pos:pos(x),memory:{field:2,out:!!n},room:{name:'home'},ticksToLive:120,
 store:{energy:n,getFreeCapacity(){return 150-this.energy}},transfer(){return OK}}}
test('a truck next to stocked miners loads before a blocked vehicle at nominal bay',()=>{
 const a=truck(9),b=truck(11),m=truck(12,48)
 assert.equal(dock.select([a,b],[m],pos(9)),b)
 global.Game={time:100};global.Memory={}
 b.store.energy=60
 for(let k=0;k<6;k++){assert(!dock.monitor(b));Game.time++}
 assert(dock.monitor(b));assert(b.memory.out)
})
test('same-field local transfer, once per batch, no hold without a partner',()=>{
 global.Game={time:10};global.Memory={}
 const h={field:2,inner:pos(8),outer:pos(9)},a=truck(9,150),b=truck(8)
 assert.deepEqual(relay.stage([a],[h],'home'),[a])
 assert.equal(relay.stage([a,b],[h],'home').length,0)
 a.store.energy=0;b.store.energy=150
 assert.equal(relay.stage([a,b],[h],'home').length,2)
 assert.equal(Memory.gateRelays,1)
})
test('failed rendezvous stops after five ticks',()=>{
 global.Game={time:50};global.Memory={}
 const a=truck(11,150),b=truck(6),h={field:2,inner:pos(8),outer:pos(9)}
 const stage=()=>relay.stage([a,b],[h],'home',()=>{})
 for(let i=0;i<5;i++){assert.equal(stage().length,0);Game.time++}
 assert.equal(stage().length,2);assert.equal(Memory.gateTimeouts,1)
})
test('same map and strategy at both ends, asymmetric coordinates only in plan',()=>{
 for(const seed of [41019,11989,59366,73024]){
   const original=require('../v10/plan.cjs').prepare(seed,'open','both')
   for(const v of variants){
     const r=prepare(seed,'open',v)
     assert.deepEqual(r.world,original.world)
     r.players.forEach((p,i)=>{
       const {sites,...rest}=p
       assert.deepEqual(rest,original.players[i])
       for(const h of stations(p)){
         assert.equal(Math.max(Math.abs(h.inner.x-h.outer.x),Math.abs(h.inner.y-h.outer.y)),1)
       }
     })
     for(const [k,s] of Object.entries(r.modules[0])){
       if(k!=='plan')assert.equal(s,r.modules[1][k])
       new Function('module','require',s)
     }
   }
 }
})
test('benchmark generation preserves official assertions',()=>{
 const cp=require('node:child_process'),old=cp.spawnSync,argv=process.argv
 const fs=require('fs'),write=fs.writeFileSync,mkdir=fs.mkdirSync
 try{
   process.argv=['node','run.cjs','v11relay','41019-open']
   cp.spawnSync=()=>({status:0})
   fs.mkdirSync=()=>{}
   fs.writeFileSync=(file,s)=>{new Function(s);assert.match(s,/gateIdle/);assert.match(s,/invaderHarvested/)}
   require('./run.cjs')
 }finally{cp.spawnSync=old;process.argv=argv;fs.writeFileSync=write;fs.mkdirSync=mkdir}
})
