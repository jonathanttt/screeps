'use strict'
const assert=require('node:assert/strict'),crypto=require('node:crypto')
const modules=require('./modules.cjs'),plans=require('./plans.json')
const ids=['a12','a21','a31','a32']
function verify({runs,originals}){
  for(const group of [runs,originals]){
    assert.deepEqual(group.map(s=>s.id),group===runs?[...ids,'f31']:ids)
    for(const r of group){
      const entry=plans.find(e=>e.id===r.id)
      const config=modules.expand(entry)
      if(group===runs&&entry.plan.strategy==='adaptive'){
        assert.equal(r.retireAt,r.limit+1)
        config.retireAt=r.retireAt
      }else assert(!r.retireAt)
      const sha=crypto.createHash('sha256').update(JSON.stringify(modules(entry,config))).digest('hex')
      assert.equal(sha,r.hash)
      assert.equal(r.seed,entry.plan.seed)
      assert.deepEqual(r.targets,[0,0,200,45200,180200,585200])
      let t=0,n=0,level=1
      assert.equal(r.samples[0].tick,1)
      for(const s of r.samples){
        assert(s.tick>t&&s.tick-t<=500&&s.tick<=r.limit)
        assert(s.upgrades>=n&&s.upgrades===r.targets[s.level]+s.progress)
        if(level!==s.level){
          assert.equal(level+1,s.level)
          assert.equal(r.milestones['rcl'+s.level],s.tick)
        }
        t=s.tick;n=s.upgrades;level=s.level
      }
      assert.equal(level,1+Object.keys(r.milestones).length)
      if(group===originals){
        const last=r.samples.at(-1)
        assert.equal(last.home+last.east,0)
        assert(!r.milestones.rcl5)
      }
    }
  }
  originals.forEach((original,i)=>{
    const continuing=runs[i]
    const before=r=>r.samples.filter(s=>s.tick<10000)
    assert.deepEqual(before(original),before(continuing))
    assert.equal(original.milestones.rcl3,continuing.milestones.rcl3)
  })
}
module.exports={ids,verify}
