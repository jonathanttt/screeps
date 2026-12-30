'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {classify,count}=require('./interruptions.cjs')
function snapshot(tick,x,y,delivered){
  return {tick,creeps:[[0,1,10,11,'intercept']],scores:[{rooms:{A:x,B:y},remoteHarvest:x+y}],flow:[{delivered}]}
}
test('use completed pre-hit periods, exclude transit and end censoring, keep exact 600-tick credits',()=>{
  const frames=[]
  frames[1]=snapshot(50,2000,1000,250)
  frames[13]=snapshot(650,2300,4800,5050)
  frames[14]=snapshot(700,9000,4800,10000)
  const d={frames,limit:1300,rooms:['B','A']}
  const ep={target:'A',room:'A',tick:700,delay:600}
  const r=classify(d,0,ep)
  assert.equal(r.present,true)
  assert.equal(r.high,false)
  assert.equal(r.prior,300)
  assert.equal(r.dry,false)
  assert.equal(classify(d,0,{...ep,tick:701}),null)
  assert.equal(classify(d,0,{...ep,tick:650}),null)
  assert.equal(classify(d,0,{...ep,room:'B'}),null)
  assert.equal(classify(d,0,{...ep,target:'B',room:'B'}),null)
  frames[13].flow[0].delivered++
  frames[13].creeps=[]
  const a=classify(d,0,{...ep,delay:null})
  const b=classify(d,0,{...ep,delay:601})
  assert.deepEqual(count([r,a,b])[0],{high:true,events:2,dry:2,absent:2,seats:1})
  frames[13]=snapshot(650,5800,4800,9000)
  assert.equal(classify(d,0,ep),null)
})
