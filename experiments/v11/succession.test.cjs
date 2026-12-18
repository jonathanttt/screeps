'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {select}=require('./succession.js')
global.CREEP_SPAWN_TIME=3
global.BODYPART_COST={work:100,carry:50,move:50}
const job=(role,field,slot)=>({role,field,slot,key:role+field+'-'+slot,
  body:role==='c'?['carry','carry','carry','move','move','move']:['work','work','carry','move']})
const miner=job('m',0,0),truck=job('c',0,0),other=job('m',0,1)
const unit=(s,ticksToLive=100)=>({memory:{...s},ticksToLive})
const spawn=(energyAvailable=650,level=3)=>({room:{energyAvailable,controller:{level}}})
test('preserves bootstrap and busy-spawn requests',()=>{
  assert.equal(select([miner,other,truck],[unit(miner)],spawn(300,2),0,other),other)
  assert.equal(select([miner,other,truck],[unit(miner)],{...spawn(),spawning:{}},0,other),other)
})
test('a missing truck precedes a second miner and an expiring incumbent',()=>{
  assert.equal(select([miner,other,truck],[unit(miner,1)],spawn(),0,other),truck)
})
test('blocked remote keys are never requested',()=>{
  const r=job('c',2,0)
  assert.equal(select([r],[],spawn(),0),undefined)
  assert.equal(select([r],[unit(r,1)],spawn(),0),undefined)
  assert.equal(select([r],[],spawn(),4),r)
})
test('reserve energy and keep production slot unique',()=>{
  const a=unit(miner,10)
  assert.equal(select([miner],[a],spawn(399),0),undefined)
  assert.equal(select([miner],[a],spawn(400),0),miner)
  const b={...unit(miner,1),spawning:true}
  for(const crew of [[a,b],[b,a],[b]])assert.equal(select([miner],crew,spawn(),0),undefined)
})
test('all leads stagger without overlapping an active incumbent',()=>{
  for(const role of ['m','c','u','w']){
    const leads=[]
    for(let slot=0;slot<3;slot++){
      const s=job(role,0,slot),duration=s.body.length*3
      let lead=0
      for(let t=1;t<=duration+5;t++)if(select([s],[unit(s,t)],spawn(),0)){
        assert(t<duration)
        lead=t
      }
      leads.push(lead)
    }
    assert.equal(new Set(leads).size,3)
    assert(Math.min(...leads)>0)
  }
})
test('earliest deadline wins even if later in the roster',()=>{
  assert.equal(select([miner,truck],[unit(miner,10),unit(truck,4)],spawn(),0),truck)
})
