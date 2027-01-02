'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {observe,stay,purchase,cover}=require('./sentry-policy.js')
const {patch,arms}=require('./sentry.cjs')
function setup(){
 Object.assign(global,{WORK:'work',MOVE:'move',ATTACK:'attack',HEAL:'heal',RANGED_ATTACK:'ranged',
   FIND_SOURCES:'sources',FIND_HOSTILE_CREEPS:'enemies',FIND_MY_CREEPS:'friends',
   RoomPosition:class Pos{constructor(x,y,n){this.x=x;this.y=y;this.roomName=n}}})
 const book={A:{guards:0}},r={name:'A',controller:{},energyAvailable:500,find(k){return this[k]}}
 const worker={getActiveBodyparts:k=>k===WORK?3:0},src={id:'s',pos:{x:22,y:11,isNearTo:c=>c===worker}}
 Object.assign(r,{enemies:[worker],sources:[src],friends:[]})
 const c={pos:{getRangeTo:()=>5},room:r,memory:{sent:10,target:'A'},ticksToLive:700,
   hits:400,hitsMax:400,getActiveBodyparts:p=>Number([HEAL,RANGED_ATTACK].includes(p)),
   moveTo(pos,opts){this.last=[pos,opts]}}
 return {r,book,worker,src,c}
}
test('four independent sightings of a miner, no credit for a carrier, hostile fort or protected home',()=>{
 const {r,worker,book}=setup()
 r.controller.owner={}
 observe(book,[r],1)
 delete r.controller.owner
 r.controller.safeMode=1
 observe(book,[r],2)
 delete r.controller.safeMode
 r.enemies=[{getActiveBodyparts:()=>0}]
 observe(book,[r],3)
 assert(!book.A.mine)
 r.enemies=[worker,worker]
 for(let t=4;t<=7;t++)observe(book,[r],t)
 assert.equal(book.A.mine.count,4)
 assert.equal(purchase(book.A,r,7,false).length,2)
 assert.deepEqual(purchase(book.A,r,7,true),[MOVE,RANGED_ATTACK,MOVE,HEAL])
 assert.equal(purchase(book.A,{energyAvailable:499},7,true).length,2)
 assert.equal(purchase(book.A,r,133,true).length,2)
 book.A.guards=2
 assert.equal(purchase(book.A,r,7,true).length,2)
})
test('cover uses the last known mine, expires, yields to our own miner, and avoids hostile rooms',()=>{
 const {r,book,c,worker}=setup()
 for(let t=8;t<=11;t++)observe(book,[r],t)
 const b=book.A
 r.enemies=[]
 assert(cover(c,b,205))
 assert.equal(c.last[0].x,22)
 assert(!stay(c,b,372))
 assert(!stay(c,{...b,protected:true},205))
 assert(!stay({...c,hits:150},b,205))
 assert(!cover({...c,memory:{...c.memory,target:'B'}},b,205))
 r.friends=[{...worker,pos:{isNearTo:()=>true}}]
 assert(!cover(c,b,205))
})
test('outgunned scouts do not chase defenders into a stronger volley',()=>{
 const {r,book,c}=setup()
 for(let t=7;t<=12;t++)observe(book,[r],t)
 c.pos.getRangeTo=()=>3
 const foe={getActiveBodyparts:p=>p===RANGED_ATTACK?2:0}
 r.enemies=[foe]
 global.PathFinder={search:(start,goals,options)=>{
   assert(options.flee&&goals[0].range===4)
   return {path:[{x:10,y:20}]}
 }}
 c.pos.getDirectionTo=()=>7
 c.move=d=>{c.step=d}
 assert(cover(c,book.A,19))
 assert.equal(c.step,7)
})
test('the duplicate control is byte-identical, both treatment arms change only press and the new helper',()=>{
 const {r,job}=require('./pursuit.cjs').build(3,'Charter'),original=r.modules[job.seat]
 const [a,b,p,q]=arms.map(n=>patch(original,n))
 assert.equal(a,b)
 assert.equal(a,original)
 for(const m of [p,q])assert.deepEqual(Object.keys(m).filter(k=>m[k]!==a[k]),['press','sentry'])
 assert.equal(p.press.replace('sp.room,now,false)','sp.room,now,true)'),q.press)
})
