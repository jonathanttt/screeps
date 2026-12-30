'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {slices,harvestByRoom}=require('./quarters.cjs')
test('remote harvest excludes old balances and separates third-party production in each room',()=>{
  const prev=[{rooms:{A:100,B:5000}},{rooms:{A:300}},{rooms:{}}]
  const now=[{rooms:{A:110,B:5000,C:20}},{rooms:{A:310,C:25}},{rooms:{C:75}}]
  assert.deepEqual(harvestByRoom(prev,now,0,30),[
    {room:'C',own:20,others:100},{room:'A',own:10,others:10}])
  assert.deepEqual(harvestByRoom(now,now,0,0),[])
  assert.throws(()=>harvestByRoom(prev,now,0,31))
})
test('first tick counts once, presence differs from production and co-presence is per room',()=>{
  const world={rooms:['H','A','B'],players:[{room:0}],performance:[{periods:Array(4).fill({cpu:{mean:17},over20:100})}],
    frames:Array.from({length:401},(_,j)=>{
      const t=j*50||1
      return {tick:t,scores:[{harvest:5*t,remoteHarvest:2*t,rooms:{A:2*t},upgrades:t}],
        flow:[{delivered:t}],account:{sides:[{escortCost:10,raidCost:15}]},
        cost:[{spawn:25,build:0,repair:0,tower:0}],
        creeps:[[0,1,2,2,'rm'],[0,1,2,3,'rm'],[0,2,1,3,'rm'],[0,0,1,1,'rm'],[1,1,4,4,'intercept'],[1,1,4,5,'intercept']]}
    })}
  const a=slices(world,0)
  assert.deepEqual(a[0],{home:15000,remote:10000,del:5000,net:19975,upgrades:5000,military:25,
    cpu:17,over:2,miners:3,occupied:2,coexist:1,producing:1,sites:[{room:'A',own:10000,others:0}]})
  assert.equal(a[1].net,20000)
  assert.equal(a[1].military,0)
  for(const f of world.frames)f.ledger=[{extensionValue:24000}]
  const detail=slices(world,0,true)
  assert.equal(detail[0].spawn,25)
  assert.equal(detail[1].ext,8)
  assert.equal(detail[1].spawn,0)
  world.frames[300].scores[0].remoteHarvest++
  assert.throws(()=>slices(world,0))
})
test('all four periods reconcile against the frozen leaderboard and each seat is represented',()=>{
  const rows=require('./joint-results.json').rows,data=require('./joint-quarters.json')
  assert.equal(data.length,32)
  assert.equal(new Set(data.map(x=>[x.seed,x.version,x.seat].join())).size,32)
  for(const x of data){
    const r=rows.find(y=>x.seed===y.seed&&x.version===y.version&&x.rotation===y.rotation)
    assert.equal(r.seat,x.seat)
    assert.equal(x.steps.length,4)
    assert.equal(x.steps.reduce((n,b)=>n+b.del,0),r.delivered)
    assert.equal(x.steps[3].net/5000,r.tail)
    for(const s of x.steps)assert(s.coexist<=s.occupied&&s.occupied<=s.miners)
  }
})
