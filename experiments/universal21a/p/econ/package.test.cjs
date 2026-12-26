'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {quote,infrastructure,purchase}=require('./package.js')
const base={cycle:93,ctrl:60,work:3,cargo:600,pairs:7,quality:.94,window:0,upgrade:true,support:{},credit:2500,slots:2}
test('reprice sequentially, without requiring a pre-existing reservation or surplus WORK',()=>{
 const opening=quote(base)
 assert.equal(opening.next,'rv')
 assert.equal(opening.cost,2000)
 assert(opening.gain>0)
 const miner=quote({...base,window:417})
 assert.equal(miner.next,'rm')
 assert.equal(miner.rv,0)
 const truck=quote({...base,window:312,work:5})
 assert.equal(truck.next,'rc')
 assert.equal(truck.rv+truck.rm,0)
 assert.equal(truck.rc,600)
 assert.equal(quote({...base,window:300,work:5,cargo:950}),null)
})
test('five complementary assets share a cost envelope and no duplicate gross income',()=>{
 const support={roadCost:1000,roadGain:1500,savedCycle:4,escortCost:400,escortGain:800,safety:.95}
 const p=quote({...base,support,credit:4000})
 assert.equal(p.cost,p.rv+p.rm+p.rc+p.road+p.escort)
 assert([p.rv,p.rm,p.rc,p.road,p.escort].every(x=>x>0))
 assert.equal(infrastructure(support,4000).gain,900)
 assert.equal(infrastructure(support,400).gain,400)
 assert.equal(infrastructure(support,399),undefined)
 assert.equal(quote({...base,quality:.25}),null)
 assert.equal(quote({...base,credit:1200}),null)
 assert.equal(quote({...base,upgrade:false}),null)
 assert.equal(quote({...base,window:80}),null)
})
test('execution receipts count one start for three confirmed orders and ignore non-package purchases',()=>{
 const s={bundle:{started:0,rv:0,rm:0,rc:0,paid:0}},i={}
 const buy=(role,at,cost,bundle=true)=>purchase(s,i,{bundle,role,at,cost})
 buy('rv',465,650);buy('rm',530,650);buy('rc',610,600);buy('rc',612,700,false)
 assert.deepEqual(s.bundle,{started:1,rv:1,rm:1,rc:1,paid:1900})
 buy('rv',1080,650)
 assert.equal(s.bundle.started,2)
})
