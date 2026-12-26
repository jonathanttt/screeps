'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {aggregate} = require('./compare.cjs')
const {maps,variants} = require('./protocol.json')
const obs = score=>({score,long:10,storage:0})
function rows(k) {
  const {seed,rotation,terrain,starts,programs}=maps[k]
  const roles=['V21.A','V10','V18.C'].map(v=>starts.findIndex(([name])=>name===v))
  return variants.map(variant=>{
    const triple = [obs(variant==='V22'?120:100),obs(100),obs(variant==='V22'?119:999)]
    return {seed,rotation,terrain,variant,roles,program:programs[variant][roles[0]],n:70000,
      complete:true,checkpoints:{20000:triple,70000:triple},rcl5:[30000,null,null]}
  })
}
test('same-seat comparison uses the V22 rivals and counts the exact 20% threshold',()=>{
  const a=aggregate(rows(2).concat(rows(0),rows(1)),70000)
  assert.equal(a.dual,3)
  assert.equal(a.paired.find(r=>r.player==='Counter+').medianGap,1)
  assert.equal(a.rows[0].rcl5,3)
  assert.equal(a.rows[0].stored,0)
})
test('skip unpaired maps, exclude partial finals and hide future levels',()=>{
  const data=rows(0)
  data[0].complete=false
  assert.equal(aggregate(data,70000),null)
  assert.equal(aggregate(data,20000).rows[0].rcl5,0)
  assert.equal(aggregate(data.slice(1),20000),null)
})
test('reject duplicate data, mixed programs and mixed seat order',()=>{
  const data=rows(0)
  assert.throws(()=>aggregate(data.concat(data),70000))
  assert.throws(()=>aggregate([{...data[0],program:'modified'}],70000))
  assert.throws(()=>aggregate([{...data[0],rotation:9}],70000))
})
