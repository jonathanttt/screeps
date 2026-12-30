'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {review}=require('./dividend-policy')
const {plan,roster,select,summarize,tracker}=require('./dividend.cjs')
test('release only complete rungs after confirmed revenue, orders and installation',()=>{
 const s={},p={delivered:60000,spent:10000}
 const bids=[{role:'intercept',tick:100,cost:700},{role:'intercept',tick:160,cost:700}]
 assert.equal(review(s,160,p,bids,8,false),8)
 assert.equal(review(s,760,p,bids,8,false),8)
 p.delivered+=6000
 assert.equal(review(s,1360,p,bids,8,false),8)
 bids.push({role:'intercept',tick:1370,cost:700},{role:'intercept',tick:1375,cost:700})
 assert.equal(review(s,1385,p,bids,8,true),8)
 assert.equal(review(s,1410,p,bids,8,false),12)
 assert.equal(s.budget,13300)
 p.delivered+=32000
 assert.equal(review(s,1435,p,bids,12,false),12)
 bids.push({role:'intercept',tick:1440,cost:900})
 assert.equal(review(s,1460,p,bids,11,false),12)
 assert.equal(review(s,1485,p,bids,12,false),14)
 assert.equal(review(s,2000,p,[],14,true),14)
})
test('a military and a civilian order in the same 50 ticks count separately, repeats do not',()=>{
 const observe=tracker(),C={BODYPART_COST:{ranged_attack:150,work:100},RANGED_ATTACK:'ranged_attack',ATTACK:'attack'}
 const frame={C,all:[],owner:()=>0,mem:[{}],switchI:{league:[{}]}}
 const birth=(type,n)=>({type:'creep',spawning:true,_id:type,body:Array(n).fill({type})})
 frame.all=[birth('ranged_attack',6)]
 observe({...frame,tick:1})
 const first=frame.switchI.league[0].dividend
 frame.all.push(birth('work',8))
 observe({...frame,tick:30})
 observe({...frame,tick:50})
 assert.equal(first.orders,1)
 assert.deepEqual(frame.switchI.league[0].dividend,{orders:2,big:2,war:1,bigSpend:1700,spawn:1700,firstBig:1,peak:900})
})
test('unmodified baseline, common maps, two economic controls and no passes without an actual order',()=>{
 const choices=['Picket','Wing','Corsair']
 for(const v of choices){
  const g=roster(v)
  for(const key of Object.keys(g[v].m)){
    if(['infra','he_infra'].includes(key))continue
    assert.equal(g.Dividend.m[key],g[v].m[key])
    assert.equal(g.Eight.m[key],g[v].m[key])
  }
  for(const k of ['infra','he_infra','dividend'])new Function(g.Dividend.m[k])
 }
 const table=choices.map((version,i)=>({version,growth:50+i,tail:500-i}))
 assert.equal(select([{table},{table}]),'Corsair')
 const jobs=plan(roster('Corsair')),versions=jobs[0].versions
 const rows=jobs.flatMap(j=>versions.map((version,i)=>({version,seed:j.seed,rotation:j.rotation,seat:j.roles[i],
  growth:i===3?130:100,tail:i===3?13:10,delivered:8000,survival:-50,rest:1234,military:500,
  build:24800,upgrades:70,ext:i===2?8:12,receipts:{big:0,bigSpend:0,war:0,spawn:5400}})))
 assert.deepEqual(summarize(rows,versions).repeat,[])
 for(const r of rows)if(r.version==='Dividend')Object.assign(r.receipts,{first:4800,big:1,bigSpend:900,war:1})
 assert.deepEqual(summarize(rows,versions).byTwenty,['Dividend'])
})
