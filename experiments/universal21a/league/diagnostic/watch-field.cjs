'use strict'
const assert=require('node:assert/strict')
const {file}=require('./watch-plan.cjs')
function compare(stats,job){
  const {roles,versions}=job
  assert.deepEqual(roles.slice().sort(),[0,1,2,3])
  assert.equal(stats.length,4)
  const [a,b,c,own]=roles.map((seat,i)=>({name:versions[i],seat,net:stats[seat].net}))
  assert([a,b,c,own].every(x=>Number.isSafeInteger(x.net)))
  const top=Math.max(a.net,b.net,c.net)
  const leader=[a,b,c].filter(p=>p.net===top).map(p=>p.name).join(' / ')
  return {own:own.net,leader,top,delta:own.net-top,win:own.net>top,
    twenty:top>0&&5*own.net>=6*top,percent:top>0?(own.net-top)*100/top:null}
}
function report(){
  const controls=require('./watch-results.json'),v=require('./volley-results.json')
  const runs=[...require('./watch-lock.json'),...require('./volley-lock.json')].map(job=>{
    const ref=require('./anchor-lock.json')[job.index]
    const a=require(file(job.key)),s=controls.samples.find(t=>t.index===job.index)
    assert.equal(job.seat,ref.roles[3])
    assert.equal(a.first,s.first)
    assert.equal(a.digest,s.digest)
    const out=compare(a.frames.at(-1).stats,ref)
    const path=job.arm==='Volley'?v.samples.find(t=>t.index===job.index).paths.find(p=>p.repeat===job.repeat):
      s.paths.find(p=>p.arm===job.arm&&p.repeat===job.repeat)
    assert.equal(out.own,path.frames.at(-1).net)
    return {arm:job.arm,index:job.index,repeat:job.repeat,...out}
  })
  const summary=['Harbor','Anchor','Watch','Volley'].map(arm=>{
    const group=runs.filter(g=>g.arm===arm)
    assert.equal(group.length,2*controls.samples.length)
    const avg=k=>group.reduce((sum,r)=>sum+r[k],0)/group.length
    const sweep=controls.samples.filter(s=>group.filter(g=>g.index===s.index&&g.twenty).length===2).length
    return {arm,n:group.length,wins:group.filter(r=>r.win).length,twenty:group.filter(r=>r.twenty).length,
      sweep,mean:avg('own'),peer:avg('top'),gap:avg('delta'),floor:Math.min(...group.map(r=>r.delta))}
  })
  return {runs,summary}
}
if(require.main===module){
  const r=report()
  require('./pool.cjs').saveOnce('watch-field.json',r)
  console.table(r.summary)
}
module.exports={compare,report}
