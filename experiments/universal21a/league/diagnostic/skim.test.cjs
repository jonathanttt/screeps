'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const pairs=require('./bulk-policy.js'),skim=require('./skim-policy.js')
const {balance}=require('./room-cash.cjs')
const {recorder}=require('./home-trace.cjs')
test('batch only with sustained unqueued stock and no competing floor',()=>{
  const sample={extra:6,last:{tick:990,mean:680,queued:0}}
  const call=(m=sample,j={},war={},work=12,carry=17)=>pairs(2,700,{goal:20,carry,work:5},work,m,1000,{mode:'expand',metrics:{}},j,war)
  assert.equal(call(),6)
  assert.equal(call(sample,{due:true}),2)
  assert.equal(call(sample,{hold:true}),2)
  assert.equal(call(sample,{},{restart:true}),2)
  assert.equal(call(sample,{},{},11),2)
  assert.equal(call(sample,{},{},12,11),2)
  for(const a of [{mean:599},{queued:.06},{tick:850}]){
    assert.equal(call({...sample,last:{...sample.last,...a}}),2)
  }
  assert.equal(call({...sample,extra:4}),2)
})
test('shadow pickup excludes first truck and its pile and does not issue a command',()=>{
  Object.assign(global,{Game:{time:100},Memory:{},RESOURCE_ENERGY:'energy',OK:0})
  let requests=0
  const pos={isNearTo:()=>true,inRangeTo:()=>true}
  const t=()=>({memory:{field:0,role:'c'},pos,store:{energy:50,getFreeCapacity:()=>100},pickup(){requests++;return 0}})
  const a=t(),b=t(),c=t()
  const drop=(id,amount)=>({resourceType:'energy',id,amount,pos})
  const p=[drop('r',110),drop('s',200),drop('p',25)]
  skim([a,b,c],a,p,{i:0,pos},{id:'r'},false)
  assert.equal(Memory.skim.opportunities,1)
  assert.equal(requests,0)
  skim([a,b,c],a,p,{i:0,pos},p[0],true)
  assert.equal(requests,1)
  assert(!a.memory.skim&&b.memory.skim&&!c.memory.skim)
  assert.equal(Memory.skim.actual,0)
  b.store.energy=150;Game.time++
  skim.settle([a,b,c])
  skim.settle([a,b,c])
  assert.equal(Memory.skim.actual,100)
})
test('tracked expenses reconcile ground, tombstone, regeneration and border movements once',()=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'screeps-meter-')),file=path.join(dir,'test')
  const m=recorder({H:{mines:[[8,22]],ctrl:[43,43]}},10000,1,file)
  const o={x:9,y:22,room:'H'}
  m.energy(o,1001,999)
  m.energy({...o,x:41,y:40},8,7)
  m.pick(o,1120,1001,10001,'c')
  m.spawn(o,45,46)
  m.room('H',10001)
  const trace=[JSON.parse(fs.readFileSync(file))]
  fs.unlinkSync(file);fs.rmdirSync(dir)
  const [s]=balance({horizon:1,orders:[],seat:0,trace,versions:['test'],
    stock:[{name:'H',home:'H',start:{pool:300},end:{pool:280,floor:9,dead:30},cost:0,inbound:21,outbound:4}],
    frames:[{stats:[{local:10,delivered:14,spawn:0,other:1,net:23,upgrades:5}]}]})
  assert.deepEqual(s.loss,{mine:2,ctrl:1,other:0})
  assert.equal(s.picks.mine,119)
  assert.equal(s.correction,3)
  assert.equal(s.residual,0)
})
test('survey uses identical pickup logic in both arms and touches no rival or combat code',()=>{
  const {job,r}=require('./pursuit.cjs').build(7,'Long'),old=r.modules[job.seat]
  const {build}=require('./skim-build.cjs')
  const s=build(old,'Survey'),b=build(old,'Bulk')
  assert.deepEqual(Object.keys(b).filter(k=>s[k]!==b[k]).sort(),['bulk','he_u16scale','u16scale'])
  assert.equal(build(old,'Plain').block,old.block)
  assert.equal(s.block,old.block)
  assert.match(b.u16scale,/require\('bulk'\)/)
})
