'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const {prepare,CORNERS}=require('./world.cjs')
const {validateHorizons,planScreening,loadTrajectories}=require('./fast-screen.cjs')
const sha=s=>crypto.createHash('sha256').update(s).digest('hex')

test('legacy prepare(11989, avoid|rush) preserves identical module structure and fairness',()=>{
 const a=prepare(11989,'avoid'),r=prepare(11989,'rush')
 // Byte-for-byte controls from the original three-player runner.
 assert.equal(sha(JSON.stringify(a.modules)),'fe56a5f01cf395484ea10656eb81d4d09fd8701bf75cda5129ce186c8213ef87')
 assert.equal(sha(JSON.stringify(r.modules)),'185a033821d506669aa80749c47dc874a93251d7eb383696a070f16a10afaa1d')
 for(const k of ['main','adaptive','infra','transit','scout']){
   assert.equal(sha(a.modules[0][k]),sha(r.modules[0][k]))
   assert.equal(sha(a.modules[0][k]),sha(a.modules[1][k]))
   assert.equal(sha(a.modules[0][k]),sha(a.modules[2][k]))
   assert(!a.modules[0][k].includes('P.recycle'),'legacy mode must leave module hashes untouched')
 }
})

test('extended prepare supports all 4 vacant corners, multiple seeds and shared common AI',()=>{
 for(const seed of [11989,41019,59366]){
   for(const vacant of CORNERS){
     const active=CORNERS.filter(c=>c!==vacant)
     const seats={[active[0]]:'rush',[active[1]]:'open',[active[2]]:'avoid-recycle'}
     const {players,modules}=prepare(seed,'avoid-recycle',{vacant,seats})
     assert.equal(players.length,3)
     for(const [i,p] of players.entries()){
       assert.equal(new Set(p.rooms).size,7)
       assert.equal(p.fieldGates.length,15)
       for(const [k,v] of Object.entries(modules[i])){
         new Function(v)
         if(k!=='plan')assert.equal(v,modules[0][k])
       }
     }
   }
 }
})

for(const mode of ['avoid-recycle','avoid-recycle-all'])test(mode+' with a returning miner and an idle truck at home',()=>{
 const {modules,players}=prepare(11989,mode)
 const p=players[2],source=modules[2].adaptive
 const fake=Function('P','roster','names','E','scout','BODYPART_COST','Memory','Game',source.slice(source.indexOf('function request('),source.indexOf('module.exports.loop'))+';return request')
 const home=p.rooms[0],target=p.rooms[1]
 const miner={key:'rm2-0',role:'m',field:2,slot:0,body:['work']}, truck={key:'rc2-0',role:'c',field:2,slot:0,body:['carry']}
 const request=fake(p,[{...miner,key:'rm5-0',field:5},miner,truck],p.rooms,'energy',{needed:()=>false},{work:100,carry:50},{},{time:1000})
 const donorTruck=()=>({spawning:false,room:{name:home},ticksToLive:1300,store:{energy:25},memory:{key:'local-01',role:'c',field:0,slot:1,dock:2}})
 const donorMiner=name=>({spawning:false,room:{name},ticksToLive:1300,store:{energy:0},memory:{key:'rm4-0',role:'m',field:4,slot:0}})
 function recycle(crew){
  const calls=[]
  const sp={room:{energyAvailable:300},spawnCreep:(_body,name)=>calls.push(name),store:{getFreeCapacity:()=>0,energy:300}}
  request(crew,sp,1<<2)
  return {calls,keys:crew.map(c=>c.memory.key)}
 }
 const t=donorTruck()
 if(mode==='avoid-recycle'){
  // Preserve the original short circuit as a control, including its limitation.
  assert.deepEqual(recycle([t,donorMiner(target)]),{calls:['rc2-0-1000'],keys:['local-01','rm4-0']})
 }else{
  assert.deepEqual(recycle([t,donorMiner(target)]),{calls:[],keys:['rc2-0','rm4-0']})
  assert.equal(t.memory.out,true)
  assert.equal(t.memory.dock,undefined)
 }
 assert.deepEqual(recycle([donorTruck(),donorMiner(home)]),{calls:[],keys:['rc2-0','rm2-0']})
 const expired=donorTruck()
 expired.ticksToLive=2
 assert.deepEqual(recycle([expired,donorMiner(home)]),{calls:['rc2-0-1000'],keys:['local-01','rm2-0']})
})

test('both recycle policies reproduce their recorded module hashes',()=>{
 for(const mode of ['avoid-recycle','avoid-recycle-all']){
  const record=require('./'+mode+'-15k.json')
  const seats={0:'rush',8:'rush',2:mode}
  const {modules,players}=prepare(record.seed,mode,{vacant:record.vacant,seats})
  assert.deepEqual(players.map(p=>p.rawPolicy),['rush','rush',mode])
  assert.deepEqual(modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,sha(v)]))),record.moduleHashes)
 }
 assert.throws(()=>prepare(11989,'avoid-recycle',{seats:{0:'avoid-recycle-all',2:'avoid-recycle'}}),/cannot mix/)
 const stage=planScreening().stage1
 assert(stage.some(g=>g.policy==='avoid-recycle'))
 assert(!stage.some(g=>g.policy==='avoid-recycle-all'))
})

test('vacant corners never receive a focal test or a policy',()=>{
 for(const vacant of CORNERS){
   const {stage1}=planScreening({seeds:[11989],vacant})
   for(const trial of stage1.slice(1)){
     assert.notEqual(trial.focal,vacant)
     assert.equal(trial.seats[trial.focal],trial.policy)
     assert.equal(trial.role,trial.focal===8-vacant?'apex':'wing')
   }
   assert.throws(()=>planScreening({vacant,focalSeats:[vacant]}),/occupied/)
   assert.throws(()=>prepare(11989,'rush',{vacant,seats:{[vacant]:'open'}}),/vacant/)
 }
})

test('recycling is optional and the 11989 ledger matches the published totals',()=>{
 const {modules,players}=prepare(11989,'avoid-recycle')
 const adaptiveSrc=modules[2].adaptive
 assert(adaptiveSrc.includes('if(P.recycle)'))
 assert.equal(players[2].recycle,true)
 assert.equal(players[2].hysteresis,28)
 // Compare the two recorded expense categories. Neither includes construction.
 const series=loadTrajectories().filter(s=>s.group==='3p-11989')
 const east=series.find(s=>s.seat==='East'),north=series.find(s=>s.seat==='North')
 const eastTotal=east.upgrades50k+east.spent50k
 const northTotal=north.upgrades50k+north.spent50k
 assert(Math.abs(northTotal-eastTotal)<1500,`expected matching total energy, got ${northTotal} vs ${eastTotal}`)
 assert.equal(north.spent50k-east.spent50k,143700)
})

test('T15000 matches 30/31 rankings by upgrades and 29/31 by projected RCL5',()=>{
 const results=validateHorizons([10000,12500,15000,20000])
 assert.deepEqual(results.map(r=>[r.withinGroupUpgradesMatch,r.withinGroupProjectedMatch]),
   [[29,29],[30,30],[30,29],[31,31]])
 const h15k=results.find(r=>r.horizon===15000)
 assert.equal(h15k.withinGroupUpgradesMatch,30)
 assert.equal(h15k.withinGroupProjectedMatch,29)
 assert.equal(h15k.withinGroupPairs,31)
 assert(h15k.medianAbsErrorTicks<=200,`expected <=200t median error, got ${h15k.medianAbsErrorTicks}`)
 const plan=planScreening()
 assert.equal(plan.stage1.length,15)
 assert(plan.speedupVsNaive56>=9)
})

test('packed docs/triad/screen.html contains valid embedded gzipped payload and Lab script',()=>{
 const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib')
 const html=fs.readFileSync(path.join(__dirname,'../../../docs/triad/screen.html'),'utf8')
 assert(html.includes('Screeps <b>Lab</b>'))
 for(const [,id] of html.matchAll(/\$\('([^']+)'\)/g))assert(html.includes('id="'+id+'"'),'missing control '+id)
 const encoded=html.match(/<script id="record"[^>]*>([^<]+)<\/script>/)?.[1]
 assert(encoded,'expected embedded base64 record')
 const payload=JSON.parse(zlib.gunzipSync(Buffer.from(encoded,'base64')).toString('utf8'))
 assert.equal(payload.baseline.frames.length,31)
 assert.equal(payload.recycle.frames.length,31)
 assert.equal(payload.recycle.end,15000)
 assert(payload.recycle.frames.at(-1).scores[2].upgrades>payload.baseline.frames.at(-1).scores[2].upgrades+50000)
 assert.equal(payload.recycle.frames.at(-1).scores[2].upgrades,292386)
 assert.equal(payload.allSummary.upgrades,280201)
 assert.equal(payload.allSummary.upgrades-payload.baseline.frames.at(-1).scores[2].upgrades,45394)
 assert.equal(payload.allSummary.projectedRcl5,30545)
})
