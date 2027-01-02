'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {quote,sight,pick}=require('./contest-policy.js')
const {patch}=require('./convert-build.cjs')
test('a valid target must still be mining on arrival',()=>{
  const x={work:4,hp:700,ttl:310,travel:55,samples:45,mining:true,age:8}
  assert(quote(x)>0)
  for(const override of [{work:0},{mining:false},{overlap:true},{age:65},{armed:true},{blocked:true},
    {occupied:true},{ttl:133},{samples:3}])assert(quote({...x,...override})<=0)
  assert(quote({...x,dry:true})<quote(x))
})
test('sighting expires if the tile is now empty or protected',()=>{
  Object.assign(global,{WORK:'work',HEAL:'heal',RANGED_ATTACK:'ranged',FIND_SOURCES:1,Game:{map:{getRoomLinearDistance:()=>1}}})
  const target={id:'A',hits:600,ticksToLive:900,pos:{findInRange:()=>[{}]},getActiveBodyparts:k=>k==='work'?4:0}
  const b={}
  for(let t=1;t<=30;t++)sight(b,target,t)
  const room={name:'home'},run=(own=[])=>pick({room},own,{X:b},30)
  assert.equal(run(),'X')
  assert.equal(run([{memory:{role:'intercept',target:'X'},spawning:true}]),undefined)
  assert.equal(run([{memory:{role:'intercept'},ticksToLive:100,room:{name:'X'},getActiveBodyparts:()=>1}]),undefined)
  b.protected=true
  assert.equal(run(),undefined)
  b.protected=false
  sight(b,null,31)
  assert.equal(run(),undefined)
})
test('baseline stays identical, standing down keeps current orders and escort, bid comes last',()=>{
  const {r,job}=require('./pursuit.cjs').build(5,'Long'),old=r.modules[job.seat]
  const ref=patch(old,'ClearLong'),stand=patch(old,'Stand'),contest=patch(old,'Contest')
  assert.deepEqual(patch(old,'Again'),ref)
  assert.equal(stand.iCampaign,ref.iCampaign)
  assert.match(stand.press,/act\(c,book,a\)\n  return\n/)
  assert.equal(stand.block,ref.block)
  assert.equal(contest.block,ref.block)
  assert.equal(contest.u18remote,ref.u18remote)
  const one=patch(old,'OneOrder'),intel=patch(old,'Recon')
  assert.equal(one.block,intel.block)
  assert.equal(one.contest,undefined)
  const now=10236,orders=[],issued=[]
  const Memory={v13e:{lastSpawn:now},press:{spent:0,last:0,book:{R:{samples:3,seen:now,value:500,guards:0,attempts:0}}}}
  const mod={}
  require('node:vm').runInNewContext(one.press,{module:mod,Game:{time:now,rooms:{},map:{getRoomLinearDistance:()=>1}},
    Memory,OK:0,MOVE:'move',RANGED_ATTACK:'ranged'})
  const sp={room:{name:'H',energyAvailable:1000},spawnCreep:(body,name)=>{issued.push(name);return 0}}
  const args=[sp,[1,2].map(()=>({memory:{role:'c'},ticksToLive:300})),{j:{work:6},orders},{ok:true}]
  mod.exports.run(...args)
  mod.exports.fund(...args)
  assert.equal(issued.length+orders.length+Memory.press.spent,0)
  Memory.v13e.lastSpawn--
  mod.exports.fund(...args)
  assert.equal(orders.length,1)
  assert.equal(Memory.press.spent,200)
  assert.deepEqual(issued,['cut-10236'])
  assert(contest.iCampaign.indexOf("require('block')(")<contest.iCampaign.indexOf("require('press').fund("))
})
