'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {read}=require('../engine/score.cjs'),{sample}=require('./reach-report.cjs')
const {validate}=require('../four/publish.cjs'),{file}=require('./pursuit.cjs')
const control=require('./pursuit-Meter-lock.json')[0]
const challenger=require('./pursuit-Shuttle-lock.json')[0]
const long=require('./pursuit-Long-lock.json').find(j=>j.index===control.index)
function summary(d,j){
  const i=j.seat
  assert.equal(d.homeMeter.length,12)
  return d.homeMeter.map((m,k)=>{
    const t=m.tick
    assert.equal(t,(k+1)*500)
    const f=d.frames[t/50],c=f.cost[i],v=sample(d,i,t)
    const {workTicks,emptyWork,rangeWork,usedWork}=c
    assert(workTicks>0||t<1500)
    // Use the engine's previous-tick cost ledger exclusively. Projection
    // of a creep includes body types but omits the HP of each body part.
    const {stock,peak,mean,decayEstimate,rcToU,rcToPool,cToU,cToPool,outQty,returnedQty,stayTicks}=m
    const predicted=Object.values(decayEstimate).reduce((sum,n)=>sum+n,0)
    return {t,stock,peak,mean,decayEstimate,predicted,rcToU,rcToPool,cToU,cToPool,outQty,returnedQty,
      stayTicks:stayTicks||0,workTicks,emptyWork,rangeWork,usedWork,delivery:v.delivered,
      net:v.net,upgrade:v.upgrades,spawn:v.spawn,score:v.score,homeHarvest:v.local,liquid:f.ledger[i].liquid}
  })
}
function report(partial=false){
  assert.deepEqual(control.hashes,long.hashes)
  for(const k of ['seed','roles','home','rotation','seat','terrain','ticks'])assert.deepEqual(control[k],challenger[k])
  for(const i of control.roles.slice(0,3))assert.equal(control.hashes[i],challenger.hashes[i])
  const result={seed:control.seed,home:control.home,seat:control.seat}
  for(const j of [control,challenger]){
    if(partial&&!fs.existsSync(file(j.id)))continue
    const d=validate(j,read(file(j.id)),true)
    result[j.variant]=summary(d,j)
    if(j===challenger)assert(result.Shuttle.at(-1).stayTicks>0)
  }
  return result
}
if(require.main===module){
  const partial=process.argv.includes('--partial'),r=report(partial)
  for(const k of ['Meter','Shuttle'])if(r[k])console.log(k,r[k].at(-1))
  if(!partial)fs.writeFileSync(path.join(__dirname,'home-results.json'),JSON.stringify(r)+'\n')
}
module.exports={report,summary}
