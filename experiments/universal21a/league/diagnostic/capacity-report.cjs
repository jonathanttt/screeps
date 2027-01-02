'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {sample}=require('./reach-report.cjs')
const {validate}=require('../four/publish.cjs')
const {read}=require('../engine/score.cjs'),{file,build}=require('./pursuit.cjs')
const variants=['Probe','Foundry']
function extract(variant){
  const [j]=require('./pursuit-'+variant+'-lock.json')
  assert.deepEqual(build(1,variant).job,j)
  const d=validate(j,read(file(j.id)),true),i=j.seat
  assert.equal(d.recorded,16000)
  const c=d.growthTrace
  assert.equal(c.all.established,c.all.missing-c.all.new)
  assert(c.all.only_capacity<=c.all.fail_capacity)
  const counts={}
  for(const v of Object.values(c.intervals))for(const k of Object.keys(v))counts[k]=(counts[k]||0)+v[k]
  for(const k of Object.keys(counts))assert.equal(counts[k],c.all[k])
  const stages=[]
  let first650=null
  for(const f of d.frames){
    const n=f.ledger[i].extensionValue/3000
    if(n>=7)first650??=f.tick
    if(f.tick%2000)continue
    const k=f.tick/2000-1,score=sample(d,i,f.tick)
    const peers=j.roles.slice(0,3).map(t=>[d.players[t].version,sample(d,t,f.tick).score]).sort((a,b)=>b[1]-a[1])
    stages.push({time:f.tick,extensions:n,counts:c.intervals[k],score,leader:peers[0]})
  }
  const growth=d.pursuit.orders.filter(o=>o.growth).map(({tick,role,cost,target,growth})=>({tick,role,cost,target,growth}))
  return {variant,seed:j.seed,rotation:j.rotation,home:j.home,hash:j.hashes[i],rivals:j.roles.slice(0,3).map(t=>j.hashes[t]),
    first650,stages,all:c.all,growth,foundry:d.foundry??null}
}
function report(){
  const [a,b]=variants.map(extract)
  for(const k of ['seed','rotation','home','rivals'])assert.deepEqual(a[k],b[k])
  assert.notEqual(a.hash,b.hash)
  return [a,b]
}
if(require.main===module){
  const data=report()
  fs.writeFileSync(path.join(__dirname,'capacity-results.json'),JSON.stringify(data,null,2)+'\n')
  for(const {variant,first650,all,growth,foundry,stages} of data)console.log({variant,first650,all,growth,foundry,end:stages.at(-1).score})
}
module.exports={extract,report}
