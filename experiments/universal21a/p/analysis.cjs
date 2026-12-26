'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {matches:rows}=require('../../../../pages-frontier/v21p/manifest.json')
const protocol=require('./protocol.json')
const {matches:prior}=require('../../../../pages-frontier/v21o/manifest.json')
assert.equal(rows.length,10)
for(const [i,row] of rows.entries()){
 const n=prior[i]
 assert.deepEqual([row.seed,row.baseScore,row.baseV10,row.baseThird,row.basePaid,row.baseBack,row.terrain,row.v10Hash,row.counterHash],
  [n.seed,n.candidate,n.v10,n.third,n.paid,n.back,n.terrain,n.v10Hash,n.counterHash])
 assert.equal(row.scoreDelta,row.candidate-n.candidate)
}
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
const sum=(a,k)=>a.reduce((s,r)=>s+r[k],0)
const investment=['near','center','far'].map(zone=>({zone,...Object.fromEntries([['O',prior],['P',rows]].map(([name,values])=>{
 const [count,positive,paid,back]=['Count','Positive','Paid','Back'].map(k=>sum(values,zone+k))
 return [name,{count,positive,paid,back,surplus:back-paid}]
}))}))
const paired={
 better:rows.filter(r=>r.scoreDelta>0).length,
 strongerVsV10:rows.filter(r=>r.marginPct>r.baseMarginPct).length,
 strongerVsCounter:rows.filter(r=>r.vsCounterPlus>r.baseCounterGap).length,
 scorePct:100*(sum(rows,'candidate')/sum(prior,'candidate')-1),
 meanDifference:Object.fromEntries(['candidate','v10','third','nSpawn','nMilitary','nUpgrades','nLiquid','nUnits','nBuilt','nLocal','nExternal','nReturned','nDeaths','paid','back','surplus','lateSurplus','miner','truck','reserver','scout'].map(k=>[k,(sum(rows,k)-sum(prior,k))/rows.length])),
 decisions:Object.fromEntries(['stops','redirects','shifted'].map(k=>[k,sum(rows,k)])),
 timeline:checkpoints.map(({tick,n},i)=>({tick,delta:n-mean(prior.map(r=>r.points[i].scores[0])),improved:rows.filter((r,j)=>r.points[i].scores[0]>prior[j].points[i].scores[0]).length}))
}
const d=paired.meanDifference
assert(Math.abs(d.candidate-d.nUpgrades-d.nLiquid-(d.nUnits+d.nBuilt)/2)<1e-6)
const execution=Object.fromEntries(['reservers','reserveActions','bigMiners','trucks','extraTrucks','roads','roadEnergy','homeRoads','homeRoadEnergy','escorts','escortCost','pkgStarted','pkgPaid','pkgRv','pkgRm','pkgRc','pkgControlled','pkgSitesObserved','pkgRoadsObserved','pkgRoadSites','pkgEscortSpend','pkgEscortCount'].map(k=>{
 assert(rows.every(r=>Number.isSafeInteger(r[k])&&r[k]>=0),k)
 return [k,{total:sum(rows,k),maps:rows.filter(r=>r[k]>0).length}]
}))
const result={execution,final:brief(rows),previous:brief(prior),paired,investment,byRole,checkpoints,
 income:Object.fromEntries(['back','paid','surplus','reinvest','lateIncomeRate','lateSurplus','peakActive','retaliationShots','multiTicks','counterDamage','nDamage'].map(k=>[k,avg(rows,k)])),
 coverage:Object.fromEntries(['reinvest','peakActive','multiTicks','retaliationShots','counterDamage','stops','redirects','surplus','lateSurplus','reserver'].map(k=>[k,rows.filter(x=>x[k]>0).length]))}
fs.writeFileSync(path.join(__dirname,'summary.json'),JSON.stringify(result,null,2)+'\n')
console.log(result)
console.table(rows.map(({seed,candidate,v10,third,marginPct,back,paid,surplus,peakActive,gap,reserver})=>({seed,candidate,v10,third,marginPct:+marginPct.toFixed(1),back,paid,surplus,peakActive,gap,reserver})))
