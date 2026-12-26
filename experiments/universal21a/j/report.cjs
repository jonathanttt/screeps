'use strict'
// Compare the same seat across runs, separately from the two in-game rivals.
// Time series are descriptive, not a causal estimate of individual changes.
const assert=require('node:assert/strict')
const {value,read,plateau}=require('./pack.cjs')

function seat(run,name='V21.A',t=run.limit){
  const i=run.players.findIndex(p=>p.version===name)
  const f=run.frames.find(q=>q.tick===t)
  const s=f.scores[i],l=f.ledger[i],c=f.cost[i],a=f.account.sides[i]
  const asset=l.creepValue+l.spawningValue+l.builtValue
  const out={score:value(s,l),up:s.upgrades,liquid:l.liquid,assets:asset,
    home:s.harvest-s.remoteHarvest,returned:s.returned,spawn:c.spawn,build:c.build,
    remoteCars:c.remoteCars,escort:a.escortCost,raid:a.raidCost,loss:l.lostCost}
  assert.equal(out.score,out.up+out.liquid+out.assets/2)
  return out
}

function compare(run,other){
  assert.deepEqual([run.seed,run.rotation,run.limit],[other.seed,other.rotation,other.limit])
  const me=seat(run),v10=seat(run,'V10'),war=seat(run,'V18.C'),previous=seat(other)
  const delta=Object.fromEntries(Object.keys(me).map(k=>[k,me[k]-previous[k]]))
  const timeline=[3000,6000,10000,15000,20000].map(t=>{
    const pts=seat(run,'V21.A',t).score
    return {t,vsI4:pts-seat(other,'V21.A',t).score,vsV10:pts-seat(run,'V10',t).score,vsWar:pts-seat(run,'V18.C',t).score}
  })
  // Vary the common residual-asset weight while retaining all other terms.
  const sensitivity=[0,.25,.5,.75,1].map(w=>{
    const score=x=>x.up+x.liquid+w*x.assets
    return {w,lead:score(me)-Math.max(score(v10),score(war))}
  })
  const matches=run.policy.spawns.filter(([,role,why,due,,eta])=>role===due&&why==='succession'&&eta>0)
  const early=['m','c','rc'].map(role=>{
    const launches=matches.filter(q=>q[1]===role)
    return {role,launches:launches.length,moreThanBuild:launches.filter(q=>q[5]>q[6]).length}
  })
  return {seed:run.seed,me,v10,war,delta,timeline,sensitivity,early,gap:{J:plateau(run),I4:plateau(other)}}
}

function report(){
 const maps=[0,1,2].map(i=>compare(read('J',i),read('I4',i)))
 const sums=keys=>Object.fromEntries(keys.map(k=>[k,Object.fromEntries(Object.keys(maps[0][k]).map(metric=>[metric,maps.reduce((n,x)=>n+x[k][metric],0)]))]))
 return {maps,totals:sums(['me','v10','war','delta'])}
}
if(require.main===module)console.log(JSON.stringify(report(),null,2))
module.exports={seat,compare,report}
