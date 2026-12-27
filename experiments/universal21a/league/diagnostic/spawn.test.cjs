'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {tracker,merge}=require('./spawn.cjs')
test('free ticks separate cash, pre-existing jobs, bids and fulfilled freight',()=>{
  const s=tracker(),line={miners:1,goal:800,capacity:400,contested:false}
  const input={v13eStatus:{tick:1,capacity:850,energy:700,remote:{fleetD:[line]}},v21i:{cash:{tick:1,bid:800}}}
  s.step(1,input,false)
  input.v13eStatus.energy=800
  input.v13eStatus.tick=input.v21i.cash.tick=2
  s.step(2,input,true,{kind:'rc',cost:800})
  input.v13eStatus.tick=3
  s.step(3,input,true)
  input.v13eStatus.tick=4
  s.step(4,input,false)
  input.v13eStatus.tick=5
  line.contested=true
  s.step(5,input,false)
  const {above700:a}=s.finish(5)
  assert.deepEqual([a.existing,a.started,a.short,a.unidentified],[2,1,1,1])
  assert.deepEqual([a.freeBidOver700,a.freeBidShort,a.freeBidFunded],[2,1,1])
  assert.deepEqual([a.truckGap,a.truckGapContested,a.truckGapShort,a.truckGapReady,a.truckGapReadyPaid],[3,1,1,1,1])
})
test('spawn deposits charged once, using pre-build energy and ignoring stale bids',()=>{
  const s=tracker()
  const m={v13eStatus:{tick:1,capacity:700,energy:500},v21i:{cash:{tick:1,bid:700}}}
  s.step(1,m,false)
  m.v13eStatus.capacity=1000
  m.v13eStatus.tick=2
  s.step(2,m,false)
  s.step(3,m,true,{kind:'rc',cost:900})
  s.step(4,m,true)
  s.step(5,m,false)
  const {low,high,firstHigh}=s.finish(5)
  assert.equal(firstHigh,2)
  assert.equal(low.short,1)
  assert.equal(high.short,0)
  assert.equal(high.busy,3)
  assert.equal(high.other,1)
  assert.equal(high.paid,900)
  assert.equal(high.roles.rc.large,1)
  assert.equal(merge([low,high,high]).paid,1800)
})
test('observer tracks paid orders of independent physical seats, not names',()=>{
  const {create}=require('./observer.cjs')
  const m={v13eStatus:{tick:1,capacity:1000,energy:1000},creeps:{worker:{role:'rc'}}}
  const ctx={mem:[m,m],logs:[],result:{limit:4},owner:c=>c.player,C:{BODYPART_COST:{carry:50}}}
  const actor={type:'creep',player:1,name:'worker',room:'W1N1',spawning:true,body:Array(16).fill({type:'carry'})}
  const obs=create({candidate:1,players:[{}, {room:0}],world:{rooms:['W1N1']}},true,tracker())
  for(let tick=1;tick<=4;tick++){
    const all=[{...actor,_id:'e',player:0},{...actor,_id:tick<3?'a':'b'}]
    obs({...ctx,all,tick})
  }
  const {high}=ctx.result.diagnostic.spawn
  assert.equal(high.paid,1600)
  assert.equal(high.orders,2)
})
