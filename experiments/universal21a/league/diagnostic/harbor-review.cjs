'use strict'
const assert=require('node:assert/strict'),path=require('node:path')
const {read}=require('../engine/score.cjs')
const {validate}=require('../four/publish.cjs')
const {stages}=require('./harbor.cjs')
function compare(old,trial,i,window){
  assert.equal(old.length,trial.length)
  const flow=f=>[f.scores[i].harvest,f.scores[i].remoteHarvest,f.scores[i].upgrades,
    f.cost[i].spawn,f.cost[i].remoteCars,f.flow[i].delivered]
  const end=trial.at(-1).switchI.league[i].harbor
  const out={from:window.from,to:window.to,original:window.renew.offered,
    firstDiff:null,firstBid:null,firstSelection:null,firstSpawn:end.first}
  for(const [n,f] of trial.entries()){
    assert.equal(f.tick,old[n].tick)
    const a=f.switchI.league[i].harbor
    if(a.bid>0)out.firstBid??=f.tick
    if(a.selected>0)out.firstSelection??=f.tick
    if(!out.firstDiff){
      const p=flow(old[n])
      if(flow(f).some((x,k)=>x!==p[k]))out.firstDiff=f.tick
    }
  }
  out.before=out.firstDiff!==null&&(out.firstBid===null||out.firstDiff<out.firstBid)
  const [a,b]=[window.from,window.to].map(t=>trial.find(f=>f.tick===t).switchI.league[i])
  out.offered=b.succession.offered-a.succession.offered
  out.advance=b.succession.advanced-a.succession.advanced
  out.gates={}
  for(const k of [...stages,'started','bid']){
    const count=b.harbor[k]-a.harbor[k]
    assert(count>=0)
    out.gates[k]=count
  }
  return out
}
function review(){
  const original=require('./succession-lock.json')
  const windows=require('./succession-fleet.json')
  return require('./harbor-lock.json').map(job=>{
    const {seed,rotation}=job
    const prior=original.find(j=>j.seed===seed&&j.rotation===rotation)
    assert.equal(job.terrain,prior.terrain)
    assert.deepEqual(job.roles,prior.roles)
    const i=job.roles[3]
    const [a,b]=[prior,job].map(j=>{
      const d=read(path.join(__dirname,'results',j.id+'.json.gz'))
      validate(j,d,true)
      return d.frames
    })
    const w=windows.find(w=>w.seed===seed&&w.rotation===rotation&&w.watch===3)
    return {seed,rotation,room:w.room,...compare(a,b,i,w.steps[1])}
  })
}
if(require.main===module){
  const data=review()
  require('./pool.cjs').saveOnce('harbor-review.json',data)
  for(const r of data)console.log(r.seed,r.room,r.firstDiff,r.firstBid,r.firstSelection,r.firstSpawn,r.original,r.offered,r.advance,r.gates.bid)
}
module.exports={compare,review}
