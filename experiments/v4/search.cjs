'use strict'
const fs=require('node:fs')
const {search,estimate}=require('../../docs/logistics.js')
process.chdir(__dirname)
const ranking=search({budget:360,seed:42})
const trials=[...ranking.slice(0,5),...([1,2].map(n=>ranking.find(r=>r.plan.containers===n)))]
const plans=trials.map((r,i)=>({...r,rank:ranking.indexOf(r)+1,id:i<5?'top'+(i+1):'bin'+(i-4)}))
const control={order:'m0 c0 m1 c1 m2 m3 c2 c3 m4 m5 u0 u1 u2 u3 u4 u5 u6 u7 u8 u9'.split(' '),docks:[[23,31],[27,31]],containers:0,buildAt:0,retireAt:4800,upgraders:10}
plans.push({id:'control',plan:control,...estimate(control)})
fs.writeFileSync('plans.json',JSON.stringify(plans,null,2)+'\n')
fs.mkdirSync('results',{recursive:true})
fs.writeFileSync('results/search.json',JSON.stringify(ranking))
console.table(plans.map(r=>({id:r.id,trial:r.trial,rank:r.rank,estimated:r.hit,docks:r.plan.docks.join('/'),containers:r.plan.containers,at:r.plan.buildAt})))
