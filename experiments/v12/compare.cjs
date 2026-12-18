'use strict'
// Work only on the validated, portable replay bundle. Fixed tick horizons
// prevent longer races from getting credit for more time to move cargo.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const assert=require('node:assert/strict')
const {gitHash}=require('./pack.cjs')
function measure(dir,seed,k,entry){
 const b=fs.readFileSync(path.join(dir,entry.path))
 assert.equal(gitHash(b),entry.hash)
 const r=JSON.parse(z.gunzipSync(b))
 assert.equal(r.seed,+seed);assert.equal(r.version,k)
 const scores=t=>r.frames.find(f=>f.tick===t).scores
 return r.players.map(({milestones:m,room},i)=>{
   const sample=scores(25000)[i],s=sample.station||{}
   const site=r.sites.find(h=>h.side===i)
   if(k!=='v10'){
     assert(site)
     assert.deepEqual(r.frames.at(-1).scores[i].station,r.logistics[i])
     for(const f of r.frames){
       const q=f.scores[i].station
       const st=f.rooms[room].depots.find(([x,y])=>x===site.x&&y===site.y)
       if(k==='container'){
         assert.equal(q.deposited+(q.autoStored||0)-q.withdrawn,q.stock)
         assert.equal(q.stock,st?.[2]||0)
         if(q.firstOnline){
           assert.equal(st?.[4],-1)
           assert(q.firstOnline<=f.tick)
         }
       }else{
         assert(!st)
         assert.equal(q.stationBuild+q.stationRepair,0)
       }
     }
   }
   const samples=r.frames.filter(f=>f.tick%50===0&&f.tick<=25000&&f.tick>=Math.max(1,s.firstOnline||1))
   // Snapshot diagnostic, not an exact count of pickup opportunities.
   // V10 has no site, so project the paired coordinate onto its replay.
   const point=site||require('./plan.cjs').prepare(+seed,'open','ground').players[i].sites[0]
   const near={loadedRoom:0,loadedNear:0,framesWithLoad:0,framesWithBoth:0}
   for(const f of r.frames){
     if(f.tick<=12000||f.tick%50!==0||f.tick>25000)continue
     let loaded=false,empty=false
     for(const [role,x,y,e,owner] of f.rooms[room].dots){
       if(role!==1||owner!==i)continue
       const range=Math.max(Math.abs(x-point.x),Math.abs(y-point.y))
       if(e>=50){near.loadedRoom++;if(range<=1){loaded=true;near.loadedNear++}}
       if(e===0&&range<=5)empty=true
     }
     if(loaded)near.framesWithLoad++
     if(loaded&&empty)near.framesWithBoth++
   }
   return {seed:+seed,side:i?'SE':'NW',variant:k,rcl5:m.rcl5,rcl4:m.rcl4,x:site?.x,y:site?.y,
     online:m.station||null,upgrade25:sample.upgrades,upgrade10to25:sample.upgrades-scores(10000)[i].upgrades,
     local25:sample.harvested-sample.remoteHarvest,returned25:sample.returned,spawn25:sample.spent,
     build25:s.stationBuild,repair25:s.stationRepair,in25:k==='ground'?s.dropped:s.deposited,
     out25:k==='ground'?s.picked:s.withdrawn,stock25:s.stock,auto25:s.autoStored||0,
     ...near,sampledPeak25:k==='v10'?null:Math.max(0,...samples.map(f=>f.scores[i].station.stock))}
 })
}
function compare(dir){
 const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')))
 const rows=[]
 for(const [seed,g] of Object.entries(m)){
   if(!g.container||!g.ground||!g.v10)continue
   const results=['v10','ground','container'].map(k=>measure(dir,seed,k,g[k]))
   for(const i of [0,1]){
     const [base,a,b]=results.map(list=>list[i])
     assert.deepEqual([a.x,a.y],[b.x,b.y])
     rows.push({seed,side:a.side,saved:a.rcl5-b.rcl5,vsBase:base.rcl5-b.rcl5,base,a,b})
   }
 }
 return rows
}
if(require.main===module){
 const rows=compare(process.argv[2]||path.join(__dirname,'../../docs/v12'))
 if(process.argv.includes('--csv')){
   const values=rows.flatMap(r=>[r.base,r.a,r.b])
   const columns=Object.keys(values[0])
   console.log(columns.join(','))
   for(const r of values)console.log(columns.map(key=>r[key]??'').join(','))
 }else console.log(JSON.stringify(rows,null,2))
}
module.exports={measure,compare}
