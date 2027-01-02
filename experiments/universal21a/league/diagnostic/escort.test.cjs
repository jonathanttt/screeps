'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {apply,monitor,arms}=require('./escort.cjs')
test('both repetitions change only contested escorts at capacity 600 or 650',()=>{
  const {r,job}=require('./pursuit.cjs').build(7,'Clear')
  const original=r.modules[job.seat]
  for(const arm of arms){
    const m=apply(original,arm)
    assert.deepEqual(Object.keys(m).filter(k=>m[k]!==original[k]),arm.startsWith('Trio')?[]:['desk'])
    const ctx={exports:{}}
    new Function('module','require',m.desk)(ctx,require)
    for(let cap=300;cap<=1000;cap+=50)for(const contested of [true,false]){
      const rule=source=>{const c={exports:{}};new Function('module','require',source)(c,require);return c.exports.corps(cap,contested)}
      const choice=ctx.exports.corps(cap,contested)
      if(arm.startsWith('Medic')&&contested&&[600,650].includes(cap))assert.deepEqual(choice,{r:1,h:1})
      else assert.deepEqual(choice,rule(original.desk))
    }
  }
})
test('record the capacity when ordered, skip carry-in births, measure actual duty and fire',()=>{
  const monitorUnit=monitor(),base=[{type:'spawn',room:'A'},...Array(6).fill({type:'extension',room:'A'})]
  const h={type:'creep',_id:'d',name:'g',room:'B',spawning:true,body:[{type:'ranged'}]}
  const step=(t,arr,log=[])=>monitorUnit(t,base.concat(arr),[JSON.stringify(log)],[{creeps:{g:{block:true,role:'intercept',target:'B'}}}],0,()=>0,
    {RANGED_ATTACK:'ranged',HEAL:'heal',BODYPART_COST:{ranged:150},EVENT_ATTACK:1})
  assert.equal(step(0,[{...h,_id:'old'}]).length,0)
  step(1,[h,{type:'extension',room:'A'}])
  step(2,[{...h,spawning:false}])
  const [x]=step(3,[],[{event:1,objectId:'d',data:{targetId:'other',damage:10}}])
  assert.equal(x.cap,600)
  assert.equal(x.here,1)
  assert.equal(x.fire,10)
  assert.equal(x.last,2)
})
