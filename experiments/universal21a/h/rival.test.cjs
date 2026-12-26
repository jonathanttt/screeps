'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {match,deploy}=require('./rival.cjs')
const base=require('./match.cjs')
test('raids keep both test competitors and change only the third program',()=>{
 for(const [i,seed] of base.seeds.entries())for(const v of ['A2','A8']){
   const r=match(seed,i,v),h=base.match(seed,i,'H'+v[1])
   assert.deepEqual(r.world.terrain,h.world.terrain)
   assert.deepEqual(r.players.map(p=>p.spawn),h.players.map(p=>p.spawn))
   for(const [j,p] of r.players.entries()){
     assert.equal(p.hash===h.players[j].hash,p.version!=='V18.C')
   }
   assert.equal(new Set(r.targets.map(t=>t.victim)).size,2)
   for(const t of r.targets)for(const room of t.places)assert(!r.players.some(p=>r.world.rooms[p.room]===room))
 }
})
test('attack waves pay for bodies, alternate first target and record only successful orders',()=>{
 const ctx={MOVE:'move',ATTACK:'attack',OK:0,Memory:{v13e:{}},Game:{creeps:{},spawns:{}}}
 const run=require('node:vm').runInNewContext('('+deploy.toString()+')',ctx)
 let rc=-6,n=0
 const sp=ctx.Game.spawns.test={room:{energyAvailable:390},spawnCreep(body){
   assert.equal(body.join(','),'move,move,move,attack,attack,attack')
   n++
   return rc
 }}
 for(const t of [3999,4000]){ctx.Game.time=t;run([],[])}
 assert.equal(ctx.Memory.duel.orders.length,0)
 assert.equal(n,1)
 sp.room.energyAvailable=389
 ctx.Game.time=4001;run([],[])
 assert.equal(n,1)
 sp.room.energyAvailable=390;rc=0
 for(const t of [4002,4021,4050,5600,5619,5700]){ctx.Game.time=t;run([],[])}
 assert.equal(ctx.Memory.duel.orders.map(o=>o.dest).join(','),'0,1,1,0')
 assert.equal(n,5)
})
test('J is limited to the diagnostic seat and changes only remote order eligibility',()=>{
 const run=require('./pilot.cjs').match
 assert.throws(()=>run(717435,0,'J'))
 const x=run(673934,2,'J'),b=base.match(673934,2,'H0')
 const m=x.modules[x.candidate],n=b.modules[b.candidate]
 assert.deepEqual(Object.keys(m).filter(k=>m[k]!==n[k]),['u18remote'])
 assert.match(m.u18remote,/healthy\('workGate'\)>=10/)
})
