'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {verify}=require('./fork-run.cjs')
const {eligible,instrument}=require('./fork-collect.cjs')
const {patch,arms}=require('./fork-plan.cjs')
const {analyze,paired}=require('./fork-report.cjs')
const decide=require('./fork-policy.js')
const bid={line:'a',gain:900,cost:600,bank:425,protected:false}
test('record positive-value blocked renewals and preserve the local production floor',()=>{
  assert(eligible(bid))
  for(const patch of [{gain:0},{cost:800},{bank:299},{bank:600},{hold:true},{due:'m'},{due:'c'}]){
    assert.equal(eligible({...bid,...patch}),false)
  }
  for(const mode of ['Wait','Fit']){
    assert.equal(decide(mode,{},{...bid,protected:true},1),undefined)
    assert.equal(decide(mode,{},{...bid,bank:600},1),undefined)
  }
  assert.equal(decide('Base',{},bid,1),undefined)
})
test('one wait window cancels on timeout, a different line or a skipped tick',()=>{
  const q={}
  for(let t=100;t<124;t++)assert.deepEqual(decide('Wait',q,bid,t),{reserve:600})
  assert.equal(decide('Wait',q,bid,124),undefined)
  for(const [t,b] of [[102,bid],[101,{...bid,line:'b'}],[101,{...bid,protected:true}]]){
    const s={}
    decide('Wait',s,bid,100)
    assert.equal(decide('Wait',s,b,t),undefined)
    assert.equal(s.done,true)
  }
  const a={}
  assert.deepEqual(decide('Fit',a,bid,3),{cost:400,pairs:4,gain:600})
  assert.equal(decide('Fit',a,bid,4),undefined)
})
test('compiled strategy modules are identical across all four runs',()=>{
  const m=instrument(require('./harbor.cjs').roster().Harbor.m)
  const code=patch(m,'Base')
  for(const name of ['forkPolicy','u18remote','he_u18remote'])new Function(code[name])
  for(const arm of arms)assert.deepEqual(patch(m,arm),code)
})
test('reject an altered object, memory or clock at restart',()=>{
  const data={collections:['env','users','users.code','rooms','rooms.objects','rooms.terrain'].map(name=>
    ({name,data:[name==='env'?{data:{gameTime:100,x:'{}'}}:{hits:75}]}))}
  verify(data,structuredClone(data),['x'])
  for(const modify of [x=>x[4].data[0].hits++,x=>x[0].data[0].data.gameTime++,x=>x[0].data[0].data.x='bad']){
    const d=structuredClone(data)
    modify(d.collections)
    assert.throws(()=>verify(data,d,['x']))
  }
})
test('compare only information preceding the order and flag unmatched runs',()=>{
  const group=arms.map(arm=>({arm,trace:[{t:2,...bid,action:arm}],early:['a','b',arm],frames:[{}]}))
  assert.equal(paired(group).match,true)
  group[1].early[1]='c'
  assert.equal(paired(group).why,'world')
  group[1].trace[0].bank++
  assert.equal(paired(group).why,'order')
  group[0].trace=[]
  assert.equal(paired(group).why,'noBid')
})
test('reserve without a new order is not a changed dispatch',()=>{
  const base={first:{t:3},orders:[{t:5,role:'rc',price:500}]}
  const wait={...base,used:2}
  const fit={orders:[{t:3,role:'rc',price:500}]}
  assert.deepEqual(require('./fork-report.cjs').dispatch([base,base,wait,fit]),{stable:true,Wait:false,Fit:true})
})
test('test the observed control spread, survival, sample size and per-map income before promotion',()=>{
  const sets=Array.from({length:8},(_,j)=>({match:true,seed:j%2,arms:[10,14,17,18].map((net,i)=>
     ({orders:[],frames:[{net,upgrades:5,lost:i===3?1:0}]}))}))
  const results=()=>analyze(sets).summaries[1].effects.map(x=>x.passes)
  assert.deepEqual(results(),[true,false])
  sets[0].match=false
  assert.deepEqual(results(),[false,false])
  sets[0].match=true
  sets[0].arms[2].frames[0].net=5
  assert.deepEqual(results(),[false,false])
})
