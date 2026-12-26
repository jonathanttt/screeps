'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {matches:rows}=require('../../../../pages-frontier/v21n/manifest.json')
const protocol=require('./protocol.json')
assert.deepEqual(rows.map(x=>x.seed),protocol.seeds)
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length
const median=a=>{const b=a.slice().sort((x,y)=>x-y);return mean([b[4],b[5]])}
const avg=(a,k)=>mean(a.map(x=>x[k]))
const brief=a=>({n:a.length,vsV10:a.filter(r=>r.vsV10).length,above:a.filter(r=>r.candidate>r.v10).length,beatsThird:a.filter(r=>r.beatsThird).length,
 both:a.filter(r=>r.passed).length,first:a.filter(r=>r.candidate>r.v10&&r.candidate>r.third).length,
 meanPct:avg(a,'marginPct'),medianPct:median(a.map(r=>r.marginPct)),aggregatePct:(avg(a,'candidate')/avg(a,'v10')-1)*100})
const byRole=['n','v10','counter'].map(p=>Object.fromEntries(['Local','External','Returned','Delivered','Military','Deaths','Spawn','Upgrades'].map(k=>[k,avg(rows,p+k)])))
const checkpoints=rows[0].points.map((p,i)=>{
 const a=rows.map(x=>x.points[i])
 const [n,v,c]=[0,1,2].map(j=>mean(a.map(b=>b.scores[j])))
 return {tick:p.tick,n,v,c,returned:avg(a,'returned'),back:avg(a,'back'),paid:avg(a,'paid'),military:avg(a,'military'),
 leadingV10:a.filter(b=>b.scores[0]>b.scores[1]).length,clear20:a.filter(b=>b.scores[0]*5>=6*b.scores[1]).length,
 aheadCounter:a.filter(b=>b.scores[0]>b.scores[2]).length}
})
const result={final:brief(rows),byRole,checkpoints,
 income:Object.fromEntries(['back','paid','surplus','reinvest','lateIncomeRate','lateSurplus','peakActive','retaliationShots','multiTicks','counterDamage','nDamage'].map(k=>[k,avg(rows,k)])),
 coverage:Object.fromEntries(['reinvest','peakActive','multiTicks','retaliationShots','counterDamage','surplus','lateSurplus','reserver'].map(k=>[k,rows.filter(x=>x[k]>0).length]))}
fs.writeFileSync(path.join(__dirname,'summary.json'),JSON.stringify(result,null,2)+'\n')
console.log(result)
console.table(rows.map(({seed,candidate,v10,third,marginPct,back,paid,surplus,peakActive,gap,reserver})=>({seed,candidate,v10,third,marginPct:+marginPct.toFixed(1),back,paid,surplus,peakActive,gap,reserver})))
