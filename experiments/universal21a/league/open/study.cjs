'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {read}=require('../engine/score.cjs'),{file}=require('./duel.cjs')
const {breakdown}=require('./breakdown.cjs'),pins=require('./pair.json')
function study(p){
  const d=read(file(p)),a=breakdown(d,p)
  assert(a.valid)
  const ids=[p.leg,1-p.leg]
  const players=a.players.map((s,j)=>{
    const i=ids[j],flow=d.flow[i],l=d.ledger[i]
    const assets=l.builtValue+l.creepValue+l.spawningValue
    const scores=[0,.5,1].map(w=>s.upgrades+l.liquid+assets*w)
    assert.equal(scores[1],s.score)
    return {name:s.player,home:s.home,first:s.first,rcl:s.rcl,score:s.score,scores,liquid:l.liquid,assets,
      structures:l.builtValue,roads:l.roadValue,remoteSpent:flow.spent,remoteIn:flow.inbound,
      ...a.total.sides[j],cpu:s.cpu,over20:d.performance[i].periods.reduce((n,x)=>n+x.over20,0)}
  })
  const stages=[a.contact.beforeRoom,a.contact.beforeHit].map(w=>w&&({t:w.through,sides:w.sides}))
  const windows=a.windows.map(w=>({tick:w.through,sides:w.sides,assets:w.end.map(s=>s.buildings)}))
  return {leg:p.leg,seed:p.seed,limit:p.limit,contact:a.contact.firstRoom,hit:a.contact.firstHit,stages,players,windows}
}
function summarize(){
  const legs=pins.filter(p=>fs.existsSync(file(p))).map(study)
  assert(legs.length)
  return {paired:legs.length===2,legs}
}
if(require.main===module){
  const data=summarize()
  for(const row of data.legs){
    fs.writeFileSync(path.join(__dirname,'public-leg-'+row.leg+'.json'),JSON.stringify(row,null,2)+'\n')
    console.log(row.leg,row.players.map(x=>[x.name,x.score,x.remoteSpent,x.cpu.mean,x.over20]))
  }
}
module.exports={study,summarize}
