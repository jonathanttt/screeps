'use strict'
// Paired results from the content-addressed public bundle. Avoid weighting
// slower versions more by keeping the economic checkpoint at T25,000.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const assert=require('node:assert/strict')
const {gitHash}=require('./pack.cjs')
function compare(dir){
 const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')))
 const rows=[]
 for(const [seed,group] of Object.entries(m)){
   let opening
   for(const version of ['v10','ground','container','dynamic']){
     const v=group[version],bytes=fs.readFileSync(path.join(dir,v.path))
     assert.equal(gitHash(bytes),v.hash)
     const r=JSON.parse(z.gunzipSync(bytes))
     const sample=t=>r.frames.find(f=>f.tick===t).scores
     const start=r.frames.filter(f=>f.tick<3000&&f.tick%50===0).map(f=>
       f.scores.map(({upgrades,spent,harvested,remoteHarvest,returned})=>[upgrades,spent,harvested,remoteHarvest,returned]))
     if(version==='v10')opening=start
     if(version==='dynamic')assert.deepEqual(start,opening,'V10 economic trajectory before activation: '+seed)
     const at25=sample(25000),at10=sample(10000)
     for(const [i,p] of r.players.entries()){
       const d=r.logistics[i],hist=d.history||[],score=at25[i],st=score.station
       const trial=hist.find(e=>e.phase==='ground'),x=trial?.site
       const tick=p.milestones.rcl5
       rows.push({seed:+seed,side:i?'SE':'NW',version,rcl5:tick,
         vsV10:group.v10.summary[i].rcl5-tick,vsGround:group.ground.summary[i].rcl5-tick,
         vsContainer:group.container.summary[i].rcl5-tick,
         firstGround:trial?.tick,firstX:x?.x,firstY:x?.y,loaded:x?.loaded,empty:x?.empty,meet:x?.meet,
         trials:hist.filter(e=>e.phase==='ground').length,
         decision:hist.find(e=>e.phase==='build')?.tick,online:d.firstOnline||null,finalPhase:d.phase,
         upgrade25:score.upgrades,upgrade10to25:score.upgrades-at10[i].upgrades,
         local25:score.harvested-score.remoteHarvest,return25:score.returned,spawn25:score.spent,
         build25:st?.stationBuild,repair25:st?.stationRepair,picked25:st?.picked,withdrawn25:st?.withdrawn,
         stock25:st?.stock,auto25:st?.autoStored})
     }
   }
 }
 return rows
}
function csv(rows){
 const columns=Object.keys(rows[0])
 return [columns.join(','),...rows.map(r=>columns.map(c=>r[c]??'').join(','))].join('\n')+'\n'
}
if(require.main===module){
 const dir=process.argv[2]||path.join(__dirname,'../../docs/dynamic'),rows=compare(dir)
 assert(rows.length)
 fs.writeFileSync(path.join(dir,'results.csv'),csv(rows))
 console.table(rows.filter(r=>r.version==='dynamic').map(({seed,side,rcl5,vsV10,vsGround,vsContainer,decision,online})=>
 ({seed,side,rcl5,vsV10,vsGround,vsContainer,decision,online})))
}
module.exports={compare,csv}
