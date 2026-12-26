'use strict'
const assert=require('node:assert/strict')
const {test}=require('node:test')
const zlib=require('node:zlib')
const {compact,inspect,measures}=require('./publish.cjs')
const {maps}=require('./protocol.json')
const {match}=require('./match.cjs')

// Pure deterministic observations for arithmetic checks only. No files written.
function framesUntil(n) {
  return Array.from({length:n/50+1},(_,k)=>{
    const tick=k*50||1
    const s={rcl:2,upgrades:tick*2,harvest:tick*14,remoteHarvest:tick*4,
      rooms:{A:Math.min(100,tick)*4,B:Math.max(0,tick-100)*4}}
    const l={liquid:123,spawningValue:k%2?0:100,creepValue:110,builtValue:200,attackDeaths:2,storageEnergy:21}
    const c={spawn:tick+Math.max(0,tick-20000),build:tick,repair:tick,tower:tick}
    const triple=a=>[a,a,a]
    return {tick,scores:triple(s),ledger:triple(l),cost:triple(c),flow:triple({delivered:tick*3}),
      account:{sides:triple({raidCost:30,escortCost:11})},switchI:{n:{}},v22:null,
      creeps:[],structures:[],holders:[]}
  })
}

test('Rolling rate deducts operating costs only, measured windows cover the exact horizon',()=>{
  const frames=framesUntil(25000)
  assert.equal(measures(frames,100,0).rate,9)
  assert.equal(measures(frames,399,0).long,null)
  assert.equal(measures(frames,400,0).long,9)
  const m=measures(frames,500,0)
  assert.equal(m.long,8.75)
  assert.equal(m.rate,8)
  assert.equal(m.regions,1)
  assert.equal(m.busy,50)
  assert.equal(m.military,41)
  assert.equal(m.score,50000+123+205)
})
test('A replay retains the first observation, latest partial, six-axis readings and seat order',()=>{
  const players=maps[0].starts.map(([version,room,spawn])=>({version,room,spawn,milestones:{rcl5:451}}))
  const frames=framesUntil(1000)
  frames.at(-1).v22={mode:'expand',axes:{economy:75}}
  frames.at(-1).scores[1]={...frames.at(-1).scores[1],upgrades:123}
  const {bytes,row}=compact({players,frames,seed:maps[0].seed},{roles:[1,2,0],n:1000,variant:'V22',complete:false})
  const decoded=JSON.parse(zlib.gunzipSync(bytes))
  assert.equal(decoded.frames[0].tick,1)
  assert.equal(decoded.frames.at(-1).tick,1000)
  assert.equal(decoded.frames.at(-1).v22.mode,'expand')
  assert.equal(row.checkpoints[1000][0].upgrades,123)
  assert.equal(row.checkpoints[500][0].long,null)
  assert.equal(row.complete,false)
  assert.equal(row.sha.length,64)
})
test('Refuse an incomplete game as final, different opponent or missing recorded step',()=>{
  const ref=maps[0], v='O'
  const r=match(ref.seed,ref.rotation,v)
  const run={seed:ref.seed,rotation:ref.rotation,variant:v,engine:'4.4.3',players:r.players,
    terrain:r.world.terrain,limit:70000,frames:framesUntil(500),complete:false,recorded:500}
  assert.equal(inspect(run,v,ref,false).n,500)
  assert.throws(()=>inspect({...run,complete:true},v,ref,true))
  assert.throws(()=>inspect({...run,frames:run.frames.slice(1)},v,ref,false))
  run.players[0].hash='different'
  assert.throws(()=>inspect(run,v,ref,false), /hash mismatch/)
})
