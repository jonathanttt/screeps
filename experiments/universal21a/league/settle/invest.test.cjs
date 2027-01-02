'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {need,run}=require('./invest.js')
const {request}=require('./local.js')
Object.assign(global,{WORK:'work',MOVE:'move',CLAIM:'claim',CARRY:'carry',BODYPART_COST:{move:50,carry:50,work:100,claim:600},
  FIND_HOSTILE_CREEPS:1,FIND_HOSTILE_STRUCTURES:2,FIND_MY_SPAWNS:3,OK:0})
test('an isolated second town can use a 300-energy bank, and replaces a drill before death',()=>{
  const lines=[{visiting:false},{visiting:false}],crew=[]
  for(let n=0;n<12;n++){
    const x=request(crew,lines)
    assert(x.body.reduce((v,k)=>v+BODYPART_COST[k],0)<=300)
    crew.push({memory:x,ticksToLive:900})
  }
  assert.equal(request(crew,lines),undefined)
  crew[1].ticksToLive=50
  assert.equal(request(crew,lines).job,'drill')
  lines[0].visiting=true
  assert.equal(request(crew,lines),undefined)
})
test('four equally priced slots with different bodies and one replacement',()=>{
  for(const mode of ['pair','flex']){
    const u=[]
    for(let i=0;i<4;i++){
      const a=need({mode},true,u)
      assert.equal(a.slot,i)
      assert.equal(a.pioneerJob,mode==='pair'?(i<2?'drill':'build'):undefined)
      assert.equal(a.body.reduce((v,k)=>v+BODYPART_COST[k],0),700)
      u.push({memory:a,spawning:true})
    }
    assert.equal(need({mode},true,u),null)
    u[2].spawning=false;u[2].ticksToLive=85
    assert.equal(need({mode},true,u).slot,2)
  }
})
test('only finance a claim after revenue covers the trial and home can afford it',()=>{
  const plan={home:'a',room:'b',mode:'flex'},calls=[]
  const spawn={spawnCreep:(body,name,{memory})=>{calls.push([body,memory]);return OK}}
  const s={pilotPaid:900,delivered:899}
  global.Memory={v13e:{outposts:{rooms:{b:s}}},v13eStatus:{ok:true,tick:11}}
  const p={controller:{my:true,owner:{username:'team'}},storage:{store:{energy:2100}},energyAvailable:700,find:()=>[spawn]}
  const t={controller:{},find:()=>[]}
  global.Game={creeps:{},time:11,rooms:{a:p,b:t},gcl:{level:1}}
  run(plan)
  s.delivered=900;run(plan)
  Game.gcl.level=2;p.energyAvailable=640;run(plan)
  p.energyAvailable=700;t.controller.reservation={username:'other'};run(plan)
  delete t.controller.reservation;Memory.v13e.lastSpawn=11;run(plan)
  delete Memory.v13e.lastSpawn;Memory.v13eStatus.wartime={blockRemote:true};run(plan)
  delete Memory.v13eStatus.wartime;run({...plan,mode:'remote'})
  assert.equal(calls.length,0)
  run(plan)
  assert.deepEqual(calls,[[[CLAIM,MOVE],{settler:'claim',colony:'b'}]])
  assert.equal(Memory.invest.paid,0)
  Game.time++
  run(plan)
  assert.equal(Memory.invest.missed,1)
  assert.equal(Memory.invest.paid,0)
  Memory.v13eStatus.tick=Game.time
  run(plan)
  Game.creeps['open-12']={memory:{}}
  Game.time++
  run(plan)
  assert.equal(Memory.invest.paid,650)
})
