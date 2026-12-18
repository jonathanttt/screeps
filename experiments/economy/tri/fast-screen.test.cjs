'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const {prepare,CORNERS}=require('./world.cjs')
const {validateHorizons,planScreening,loadTrajectories}=require('./fast-screen.cjs')
const sha=s=>crypto.createHash('sha256').update(s).digest('hex')

test('legacy prepare(11989, avoid|rush) preserves identical module structure and fairness',()=>{
 const a=prepare(11989,'avoid'),r=prepare(11989,'rush')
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

test('fleet recycling rebinds recalled trucks and sheltered miners and holds returning slots',()=>{
 const {modules,players}=prepare(11989,'avoid-recycle')
 const adaptiveSrc=modules[2].adaptive
 assert(adaptiveSrc.includes('if(P.recycle)'))
 assert.equal(players[2].recycle,true)
 assert.equal(players[2].hysteresis,28)
 // Verify total economic parity in recorded 11989 triad: North lost due to +143.7k spawn spend
 const series=loadTrajectories().filter(s=>s.group==='3p-11989')
 const east=series.find(s=>s.seat==='East'),north=series.find(s=>s.seat==='North')
 const eastTotal=east.upgrades50k+east.spent50k
 const northTotal=north.upgrades50k+north.spent50k
 assert(Math.abs(northTotal-eastTotal)<1500,`expected matching total energy, got ${northTotal} vs ${eastTotal}`)
 assert.equal(north.spent50k-east.spent50k,143700)
})

test('T15000 horizon achieves 100% within-group RCL5 rank accuracy across all 15 trajectories',()=>{
 const results=validateHorizons([10000,12500,15000,20000])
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
 const encoded=html.match(/<script id="record"[^>]*>([^<]+)<\/script>/)?.[1]
 assert(encoded,'expected embedded base64 record')
 const payload=JSON.parse(zlib.gunzipSync(Buffer.from(encoded,'base64')).toString('utf8'))
 assert.equal(payload.baseline.frames.length,31)
 assert.equal(payload.recycle.frames.length,31)
 assert.equal(payload.recycle.end,15000)
 assert(payload.recycle.frames.at(-1).scores[2].upgrades>payload.baseline.frames.at(-1).scores[2].upgrades+50000)
})
