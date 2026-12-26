'use strict'
// Compare identical windows before either side finishes, without smoothing.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
function windows(frames,i){
 const rows=frames.filter(f=>f.tick>=10000&&f.tick<=25000&&f.tick%500===0)
 assert.equal(rows.length,31)
 const mean=x=>x.reduce((a,b)=>a+b,0)/x.length
 const diff=k=>rows.slice(1).map((f,j)=>{
   assert.equal(f.tick-rows[j].tick,500)
   return f.scores[i][k]-rows[j].scores[i][k]
 })
 const metrics={}
 for(const k of ['upgrades','spent','returned']){
   const a=diff(k),avg=mean(a),sd=Math.sqrt(mean(a.map(x=>(x-avg)**2)))
   metrics[k]={avg:+avg.toFixed(1),sd:+sd.toFixed(1),cv:avg?+(sd/avg*100).toFixed(2):null}
 }
 return metrics
}
function compare(dir){
 const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')))
 const output=[]
 for(const [seed,vs] of Object.entries(m)){
   for(const [k,v] of Object.entries(vs)){
     const ref=k==='v11'||k==='v10'?vs.v10:vs.v11
     const {frames}=JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(dir,v.path))))
     v.summary.forEach((s,i)=>output.push({seed,k,side:i?'SE':'NW',t:s.rcl5,saved:ref?ref.summary[i].rcl5-s.rcl5:null,
       up:s.up25,home:s.home25,ret:s.returned25,idle:s.gate25?.idlePct,...windows(frames,i)}))
   }
 }
 return output
}
module.exports={windows,compare}
if(require.main===module)console.log(JSON.stringify(compare(process.argv[2]||path.resolve(__dirname,'../../docs/v11')),null,2))
