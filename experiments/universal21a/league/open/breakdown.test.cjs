'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {breakdown}=require('./breakdown.cjs')
const {hash}=require('../four/map.cjs')

function fixture(leg=0){
  const homes=['W4N2','W2N2'],terrain=['a','b'],limit=4000
  const p={homes,rooms:homes,terrain:hash(terrain),limit,leg,seed:123,variant:'test',
    controllers:[[0,0],[0,0]],coords:[[],[]],spawns:[[15,15],[15,15]],
    engine:'4.4.3',entrant:'alpha',guestDigest:'beta'}
  const seats=[0,1],guest=1-leg
  const players=seats.map(i=>({hash:i===leg?p.entrant:p.guestDigest,room:i,spawn:p.spawns[i],
    version:i===leg?'Greed':'TooAngel',milestones:i===leg?{}:{hit:2249}}))
  const frames=Array.from({length:81},(_,k)=>{
    const tick=k*50||1,cross=tick>=2013
    const n=i=>tick*(i===leg?2:1)
    const lost=i=>Number(i===guest&&tick>=2249)
    return {tick,structures:[[guest,1,1,'road',-1],[leg,2,2,'extension',leg],[leg,5,5,'tower',leg]],
      creeps:seats.map(i=>[i,cross?guest:i,10,10+i,'?',0]),
      scores:seats.map(i=>({harvest:n(i)*3,remoteHarvest:n(i),returned:n(i),upgrades:n(i)*2,rcl:2,rooms:{},
        alive:1,bank:150,outside:Number(cross&&i===leg),attacks:Number(i===leg&&tick>=2249),hitsTaken:lost(i)})),
      ledger:seats.map(i=>({damage:100*lost(i),attackDeaths:lost(i),lostCost:300*lost(i),lostCargo:5*lost(i),
        creepValue:250,builtValue:0,spawningValue:0,storageEnergy:0,liquid:i===leg?150:90})),
      cost:seats.map(i=>({spawn:300,build:tick,repair:0,tower:0,upgrade:n(i),boostEnergy:tick>=2001?20:0})),
      flow:seats.map(i=>({delivered:n(i)-1})),account:{sides:seats.map(()=>({raidCost:0,escortCost:0}))}}
  })
  const d={...p,terrain,rotation:leg,frames,players,complete:true,recorded:limit,
    duelCheck:{protocol:p,first:seats.map(()=>({spawn:1,harvest:25,transfer:75,upgrade:112}))},
    pairs:[{first:2013,roomTicks:1988,nearTicks:1988}],performance:seats.map(()=>({complete:true,cpu:{mean:1}}))}
  return {d,p}
}
const run=({d,p})=>breakdown(d,p)
test('2k deltas keep the first spawn, avoid double billing losses and separate progress and energy',()=>{
  const x=run(fixture())
  assert.equal(x.valid,true)
  assert.equal(x.samples.length,81)
  assert.equal(x.total.sides[0].delivered,7999)
  assert.equal(x.total.sides[0].returned,8000)
  assert.equal(x.total.sides[0].local,16000)
  assert.equal(x.total.sides[1].net,8000+3999-300-4000-20)
  assert.equal(x.total.sides[1].lostCost,300)
  assert.equal(x.total.sides[1].attackDeaths,1)
  assert.equal(x.total.liquidGap,60)
  assert.deepEqual(x.windows.map(w=>[w.from,w.through,w.gap.upgrades,w.gap.upgradeEnergy,w.sides[0].spawn]),
    [[1,2000,4000,2000,300],[2001,4000,4000,2000,0]])
})
test('observations prior to contact never include the straddling bin or use roles',()=>{
  const x=run(fixture(1))
  assert.deepEqual(x.contact.firstHit,[null,2249])
  assert.deepEqual(x.contact.firstLoss,[null,[2201,2250]])
  assert.equal(x.contact.beforeRoom.through,2000)
  assert.equal(x.contact.beforeHit.through,2200)
  assert.equal(x.contact.firstNearSample,2050)
  assert.equal(x.contact.opening.beforeRoom.guestBehindInProgress,true)
  assert.equal(x.samples[40].distance,null)
  assert.equal(x.samples[41].distance,1)
  assert.equal(x.samples[41].sides[0].inRivalHome,1)
  assert.equal(x.samples[41].sides[1].buildings.road,1)
  assert.equal(x.samples[41].sides[0].buildings.extension,1)
  assert.equal(x.samples[41].sides[0].buildings.tower,1)
})
test('swap normalizes intervals, and missing telemetry cannot pass as a clean result',()=>{
  assert.deepEqual(run(fixture(0)).windows,run(fixture(1)).windows)
  const x=fixture()
  x.d.performance[1].complete=false
  x.d.players[1].milestones={}
  x.d.pairs[0].first=1
  const a=run(x)
  assert.equal(a.valid,false)
  assert.equal(a.contact.beforeHit,null)
  assert.equal(a.contact.beforeRoom,null)
  x.d.frames[2].tick++
  assert.throws(()=>run(x),/sample/)
})
test('reject missing, incomplete and mismatched results',()=>{
  for(const edit of [d=>d.frames.pop(),d=>d.complete=false,d=>d.players[0].hash='changed',
    d=>d.rotation=1,d=>delete d.frames[2].flow[1].delivered]){
    const x=fixture()
    edit(x.d)
    assert.throws(()=>run(x))
  }
})
