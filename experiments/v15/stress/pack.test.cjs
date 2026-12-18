'use strict'
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const assert=require('node:assert/strict'),test=require('node:test')
const {sha}=require('../../v13/pack.cjs')
const {compact}=require('../pack.cjs')
const {prepare}=require('./plan.cjs')
const {validate,summarize,build}=require('./pack.cjs')

// Structural fixtures only. Nothing here starts an engine or writes to runs/.
function fixture(variant){
  const {world,players,modules,stress}=prepare(906579,'open',variant)
  const {terrain,controllers,rooms,coords,exits}=world
  const frames=[],samples=[]
  for(let tick=1;tick<=40000;tick=tick===1?50:tick+50){
    const scores=players.map(()=>({
      tick,rcl:1,progress:0,upgrades:0,spent:300,carried:0,alive:0,work:0,
      away:0,awayCars:0,bank:300,stored:0,roads:0,extensions:0,site:0,warehouse:0,
      harvested:0,remoteHarvest:0,mine0:0,mine1:0,returned:0,trips:0,
      build:0,repair:0,reserveTicks:0,reserveEvents:0
    }))
    frames.push({tick,scores,rooms:rooms.map(()=>({dots:[],piles:[],sources:[3000,3000],structures:[]}))})
    if(tick===50||tick%100===0)samples.push({tick,logistics:players.map(()=>({
      fleet14:{},starvation:{stationTicks:0,dryTicks:0,priorityTrips:0,drops:0}
    }))})
  }
  return {
    seed:906579,variant,mode:'open',engine:'4.3.4',processor:'4.4.3',end:40000,limit:40000,
    terrain,controllers,rooms,coords,exits,stress,frames,samples,cuts:[],
    players:players.map(({spawn,target,options},i)=>({
      spawn,target,options,room:i?8:0,milestones:{},stats:frames.at(-1).scores[i]
    })),
    moduleHashes:modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,sha(v)])))
  }
}
test('summary excludes T10k, includes T40k and only uses 50-tick snapshots',()=>{
  const r=fixture('cap')
  const p=r.players[0],mine=r.coords[0][0]
  for(const f of r.frames.filter(f=>f.tick>=10000)){
    const tick=f.tick,home=f.rooms[0],s=f.scores[0]
    s.work=tick>10300?5:0
    s.upgrades=Math.max(0,(tick-10300)/50)
    s.returned=515
    s.trips=2
    const [x,y]=p.spawn
    home.piles=[[...mine,6],[mine[0]+1,mine[1]-1,4],[...r.coords[0][1],18],[...r.controllers[0],48]]
    home.dots=[['rc2',x,y+2,0,0],['c0',x+1,y+1,0,0],['c1',x-3,y,0,0],['m0',x-1,y,0,0],['rc2',x,y+1,0,1]]
    if(tick===10000)home.dots.push(...structuredClone(home.dots))
    if(tick===40000)home.dots.push(['rc3',x-2,y+2,0,0])
  }
  r.frames.push({tick:10067,scores:[],rooms:[]})
  r.samples.at(-1).logistics[0]={
    fleet14:{0:{cap15:{ticks:6}},1:{cap15:{ticks:11}}},
    starvation:{dryTicks:300,stationTicks:800}
  }
  compact(r)
  assert.deepEqual(summarize(r,0),{rcl4:null,rcl5:null,longestGap:300,
    up40:594,spent40:300,emptyWorkerSamples:6,spawnCars:2,peakCars:3,
    avgPile:28,dry:37.5,perTrip:257.5,capped:17})
  const b=summarize(r,1)
  assert.equal(b.dry,null)
  assert.equal(b.perTrip,null)
  assert.equal(b.longestGap,30000)
  assert.equal(b.emptyWorkerSamples,600)
  assert.equal(b.capped,0)
})
test('reject changed maps, AI hashes, controller and spawn data and missing samples',()=>{
  const r=fixture('v14b')
  validate(r,906579,'v14b')
  const bad=change=>{
    const edited=structuredClone(r)
    change(edited)
    assert.throws(()=>validate(edited,906579,'v14b'))
  }
  bad(x=>x.stress.rooms[0].gates.pop())
  bad(x=>x.moduleHashes[0].backlog='edited')
  bad(x=>x.cuts.push({tick:100}))
  bad(x=>x.frames[50].scores[0].upgrades++)
  bad(x=>x.frames[50].scores[0].spent++)
  bad(x=>x.frames[50].scores[0].work++)
  bad(x=>x.frames.splice(400,1))
  bad(x=>x.samples.splice(200,1))
  bad(x=>x.players[0].milestones.rcl5=40000)
  bad(x=>x.samples.at(-1).logistics[0].fleet14[0]={cap15:{ticks:1}})
})
test('trigger telemetry requires an actual local queue conflict and consistent counters',()=>{
  const r=fixture('cap')
  const f=r.samples.at(-1).logistics[0].fleet14
  f[0]={cap15:{first:39998,last:40000,ticks:3,samples:120,queue:36,base:14,regular:9,expanded:20,goal:9}}
  validate(r,906579,'cap')
  f[0].cap15.goal=14
  assert.throws(()=>validate(r,906579,'cap'))
  f[0].cap15.goal=9
  f[0].cap15.ticks=4
  assert.throws(()=>validate(r,906579,'cap'))
  f[0].cap15.ticks=3
  f[0].cap15.queue=35
  assert.throws(()=>validate(r,906579,'cap'))
})
test('build and verify both gzip files, manifest, source data and CSV',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'v15-pressure-'))
  t.after(()=>{
    for(const f of fs.readdirSync(root))fs.unlinkSync(path.join(root,f))
    fs.rmdirSync(root)
  })
  const raw=(_,v)=>path.join(root,v+'.json')
  for(const v of ['v14b','cap'])fs.writeFileSync(raw(0,v),JSON.stringify(fixture(v)))
  const manifest=build(root,false,false,raw)
  const {v14b:a,cap:b}=manifest[906579]
  assert.equal(a.worldHash,b.worldHash)
  assert.notEqual(a.moduleHash,b.moduleHash)
  assert.match(a.path,/^906579-stress-v14b-[a-f0-9]{10}\.bin$/)
  assert.match(b.path,/^906579-stress-cap-[a-f0-9]{10}\.bin$/)
  assert.deepEqual(build(root,true,true,raw),manifest)
  fs.appendFileSync(raw(0,'cap'),'\n')
  assert.throws(()=>build(root,true,true,raw))
  assert.deepEqual(build(root,true),manifest)
  fs.appendFileSync(path.join(root,'stress.csv'),'edited')
  assert.throws(()=>build(root,true))
  fs.appendFileSync(path.join(root,a.path),'edited')
  assert.throws(()=>build(root,true),/strictly equal/)
})
