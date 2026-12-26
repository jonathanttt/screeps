'use strict'
// Recover the last periodic log of each interrupted run without counting
// any incomplete match toward the score. The raw scratch logs stay private.
const fs=require('fs'),assert=require('node:assert/strict')
const {maps}=require('./protocol.json')
const interruptions=[]
for(const {seed,rotation} of maps){
 const file=__dirname+'/scratch/L-'+seed+'-'+rotation+'-20000.log'
 if(!fs.existsSync(file))continue
 const a=fs.readFileSync(file,'utf8').split('\n').filter(s=>s.startsWith('{"rotation')).map(JSON.parse)
 for(let i=1;i<a.length;i++){
   if(a[i].tick!==1)continue
   const prior=a[i-1],next=a.slice(i).find(o=>o.tick===prior.tick)
   assert(prior.tick<20000&&next)
   const scores=x=>['V21.A','V10','V18.C'].map(p=>x.stats.find(u=>u[0]===p)[2])
   interruptions.push({seed,tick:prior.tick,interrupted:scores(prior),resumed:scores(next)})
 }
}
console.log(JSON.stringify(interruptions,null,2))
