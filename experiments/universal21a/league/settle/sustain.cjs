'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {get,summarize}=require('./score.cjs')
function assess(base,town){
  assert.equal(base.plan.mode,'remote')
  assert.equal(town.plan.mode,'town')
  assert.equal(town.limit,base.limit)
  const f=town.frames.at(-1),a=town.frames.at(-16)
  const final=f.tick
  assert.equal(final-a.tick,1500)
  const born=town.orders.filter(o=>['truck','use','drill'].includes(o[1]))
  assert.equal(born.reduce((sum,o)=>sum+o[3],0),f.townSpend||0)
  const late=town.orders.filter(o=>['claim','pioneer'].includes(o[1])&&o[0]>=town.first.built)
  assert.equal(late.length,0)
  const last=town.frames.slice(-16)
  const jobs=['drill','truck','use']
  const staffing=jobs.map(job=>{
    const renewed=born.filter(o=>o[1]===job&&o[0]>a.tick)
    return {job,starts:renewed.length,min:last.reduce((x,r)=>Math.min(x,r.localUnits.filter(u=>u[0]===job).length),Infinity)}
  })
  const evidence=!!town.first.built&&a.tick>=town.first.built+1500&&
    last.every(r=>!r.live.length&&r.level>0&&r.progress===15000)&&
    staffing.every(o=>o.starts>0&&o.min>0)&&f.south>a.south&&f.southUp>a.southUp
  const curves=town.frames.map((r,i)=>{
    const other=base.frames[i]
    assert.equal(r.tick,other.tick)
    return {tick:r.tick,combined:r.upgrades+r.southUp,delta:r.upgrades+r.southUp-other.upgrades,
      cashDelta:r.cash-other.cash,south:r.south,spent:r.townSpend||0,bank:r.bank}
  })
  return {table:summarize([base,town]),staffing,evidence,
    lastLife:{from:a.tick+1,to:f.tick,harvest:f.south-a.south,upgrades:f.southUp-a.southUp,
      spawn:(f.townSpend||0)-(a.townSpend||0),scoreGain:curves.at(-1).delta-curves.at(-16).delta},
    curves}
}
if(require.main===module){
  const data=assess(get('remote',8000),get('town',8000))
  fs.writeFileSync(path.join(__dirname,'sustain-results.json'),JSON.stringify(data,null,2)+'\n')
  console.log({...data,curves:undefined})
}
module.exports={assess}
