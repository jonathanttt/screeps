'use strict'
// Immutable accounting scenarios. No event, behavior or opponent is resimulated.
const assert=require('node:assert/strict')
function compare(a,b){
  const gap=a.score-b.score,net=a.net-b.net
  const left=a.mined-a.delivered
  assert(left>=0&&b.mined>=b.delivered)
  const required=Math.max(0,(12*b.score-10*a.score)/10)
  const gross=a.delivered-b.delivered
  const result={gap,net,up:a.upgrades-b.upgrades,local:a.local-b.local,
    mined:a.mined,delivered:a.delivered,received:b.delivered,gross,
    spawn:a.spawn-b.spawn,army:a.military-b.military,unsettled:left,required,
    short:a.mined<b.delivered,netAhead:net>0,stillBehind:gap+left<=0,belowTarget:left<required}
  for(const v of Object.values(result))assert(typeof v==='boolean'||Number.isFinite(v))
  return result
}
function breakdown(rows){
  const out=rows.filter(r=>r.player===r.v).map(r=>{
    const sides=rows.filter(a=>a.v===r.v&&a.trial===r.trial&&a.player!==r.player)
    assert.equal(sides.length,3)
    assert.equal(new Set([r,...sides].map(g=>g.index)).size,4)
    assert(sides.every(a=>a.seed===r.seed))
    const best=sides.sort((x,y)=>y.series[3].score-x.series[3].score)[0]
    assert.equal(r.rival,best.series[3].score)
    return {v:r.v,index:r.index,rival:best.player,home:r.room,other:best.room,
      checkpoints:r.series.map((x,i)=>compare(x,best.series[i]))}
  })
  assert.equal(out.length,24)
  assert.equal(new Set(out.map(x=>x.index+'-'+x.v)).size,24)
  return out.sort((a,b)=>a.index-b.index)
}
module.exports={compare,breakdown}
if(require.main===module){
  const games=breakdown(require('./rotation-results.json'))
  console.table(games.map(g=>[g.index,g.v,g.rival,...['gap','net','gross','unsettled','required','short'].map(k=>g.checkpoints.at(-1)[k])]))
}
