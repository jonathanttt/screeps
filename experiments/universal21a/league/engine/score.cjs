'use strict'
const {readFileSync}=require('node:fs'),{gunzipSync}=require('node:zlib')
const assert=require('node:assert/strict')
const {verifyPair,key}=require('./match.cjs')
const {measures}=require('../../v22/publish.cjs')
function read(file){return JSON.parse(gunzipSync(readFileSync(file)))}
function income(f,i){
  const s=f.scores[i],c=f.cost[i]
  return s.harvest-s.remoteHarvest+f.flow[i].delivered-c.spawn-c.build-c.repair-c.tower
}
function stats(d){
  assert.equal(d.engine,'4.4.3')
  assert.equal(d.complete,true)
  assert.equal(d.recorded,d.limit)
  assert.equal(d.limit%50,0)
  assert.equal(d.frames.length,d.limit/50+1)
  assert(d.frames.every((f,j)=>f.tick===(j*50||1)))
  assert.deepEqual(d.roles,d.league.roles)
  assert.deepEqual(d.roles.slice().sort(),[0,1,2])
  const [x,y,z]=d.roles.map(i=>d.players[i].version)
  assert.equal(z,'Counter+')
  assert.equal(d.variant,key(x,y,d.league.leg))
  assert.deepEqual([x,y,z],d.league.versions)
  const last=d.frames.at(-1)
  // Last quarter, rounded down to 50 ticks, capped at 5,000.
  const tailTicks=Math.min(5000,Math.max(50,Math.floor(d.limit/200)*50))
  const start=d.frames[(d.limit-tailTicks)/50]
  return d.roles.map(seat=>{
    const detail=last.switchI.league[seat],parts=detail.parts
    if(parts)assert.equal(Object.values(parts).reduce((a,b)=>a+b,0),last.cost[seat].spawn)
    const net=income(last,seat)-income(start,seat)
    return {version:d.players[seat].version,seat,...measures(d.frames,d.frames.length-1,seat),
      tailTicks,tailIncome:net/tailTicks,healCost:parts?(parts.heal||0):null}
  })
}
function compare(a,b){
  verifyPair(a,b)
  assert.equal(a.limit,b.limit)
  const legs=[stats(a),stats(b)]
  const rows=legs[0].map((r,i)=>{
    const avg=k=>(r[k]+legs[1][i][k])/2
    return {version:r.version,score:avg('score'),tailIncome:avg('tailIncome'),delivered:avg('delivered'),
      military:avg('military'),losses:avg('losses'),upgrades:avg('upgrades'),storage:avg('storage')}
  })
  return {seed:a.seed,rotation:a.rotation,ticks:a.limit,tailTicks:legs[0][0].tailTicks,rows,
    scoreGap:rows[0].score-rows[1].score,tailGap:rows[0].tailIncome-rows[1].tailIncome,
    aheadCounter:rows[0].score>rows[2].score,legs}
}
module.exports={stats,compare,read,income}
if(require.main===module)console.log(JSON.stringify(compare(...process.argv.slice(2,4).map(read)),null,2))
