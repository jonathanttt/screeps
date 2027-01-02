'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {assess}=require('./sustain.cjs'),{get}=require('./score.cjs')
function trace(){
  const fixed=get('remote',8000),auto=get('growth',8000),full=get('full',1200)
  assert.equal(auto.engine,full.engine)
  const data=assess(fixed,auto)
  for(const [i,r] of auto.frames.entries()){
    assert.equal(r.tick,r.decision.tick)
    data.curves[i].policy={why:r.decision.reason,extend:r.decision.extension?.reason}
  }
  assert(full.frames.some(f=>f.decision?.reason==='gcl'&&f.exported>0))
  assert(full.frames.every(f=>!f.project&&!f.progress&&!f.level))
  assert(!full.orders.some(o=>o[1]==='claim'||o[1]==='pioneer'))
  const end=full.frames.at(-1)
  data.noSlot={tick:end.tick,receipts:end.exported,project:end.project,script:full.script}
  data.forecast=auto.frames.at(-1).decision.forecast
  data.script=auto.script
  data.engine=auto.engine
  data.crossover=data.curves.find(f=>f.tick>auto.first.claim&&f.delta>0)?.tick
  return data
}
if(require.main===module){
  const data=trace()
  fs.writeFileSync(path.join(__dirname,'growth-results.json'),JSON.stringify(data)+'\n')
  console.log(JSON.stringify({...data,curves:undefined}))
}
module.exports={trace}
