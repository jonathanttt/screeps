'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {review,price}=require('./c8-policy.js')
const {release}=require('./c8.cjs')
const prior=require('./c7.cjs').release()
const {hash}=require('./base.cjs')
const {verify}=require('./c8-pack.cjs')
function input(overrides={}){
  return {now:1,count:8,cap:700,bank:2600,receipts:0,level:6,limit:40,defended:true,hold:false,demand:false,...overrides}
}
test('C8 leaves defense, retreat, fleet, pilot, remote handoff and reserve code intact',()=>{
  const c=release()
  assert.equal(c.version,'18c8-b990c499ad')
  assert.deepEqual(c,release())
  assert.equal(c.modules.main,prior.modules.main.replace(prior.version,c.version))
  for(const k of Object.keys(prior.modules))
    if(!['main','infra','u16scale','u18adaptive'].includes(k))assert.equal(c.modules[k],prior.modules[k])
  assert.match(c.modules.u18adaptive,/scaled\.scaled\s*\)\s*\{ Memory[\s\S]*large=Game.time \}/)
})
test('one hundred tick delivery burst cannot unlock the first batch, two windows can',()=>{
  const s={}
  for(let now=1;now<=201;now++){
    const r=review(s,input({now,receipts:4*(now-1)}))
    assert.equal(r.target,now===201?10:8)
  }
  assert.equal(review(s,input({now:205,receipts:900})).target,8)
})
test('reserve, war, missing staff and succession override demand, even mid-batch',()=>{
  const x=input({demand:true,bank:3000,count:9,cap:750})
  assert.equal(review({},x).target,10)
  for(const change of [{level:5},{hold:true},{defended:false},{bank:2249}])
    assert.equal(review({},{...x,...change}).target,8)
})
test('second batch requires a recently spawned large upgrader and a larger reserve',()=>{
  const x=input({demand:true,count:10,cap:800,bank:3500,now:2000})
  assert.equal(review({},x).reason,'unused')
  assert.equal(review({},{...x,large:499}).reason,'unused')
  assert.equal(review({},{...x,large:1999,bank:3399}).reason,'secondReserve')
  assert.equal(review({},{...x,large:1999}).target,12)
  assert.equal(review({},{...x,large:1999,limit:11}).target,11)
  assert.equal(review({},{...x,count:12,large:1999}).reason,'limit')
})
test('actual scaled spawn path raises WORK and travel lead only with available funds',()=>{
  const Memory={v13eStatus:{capital:{reason:'unused',bank:3000,floor:2400}}}
  const capital={price:new Function('Memory','return '+price.toString())(Memory)}
  const c=release().modules.u16scale
  const scale=new Function('require','Memory','WORK','CARRY','MOVE','BODYPART_COST','CREEP_SPAWN_TIME','Game',
    'const module={};'+c+';return module.exports')(n=>n==='capital'?capital:{target:()=>6},Memory,'w','c','m',{w:100,c:50,m:50},3,{time:500})
  const spawn=()=>{
    const crew=[['m',5,'w'],['c',6,'c']].map(([role,n,type])=>({memory:{field:0,role},ticksToLive:900,body:Array(n).fill({type})}))
    const order=scale.planSpawn({sp:{room},crew,P:{steps:[10,0,0,0,10]},seatCount:5,fields:[{i:0,weight:4,delivery:4}]})
    return [scale.costOf(order.body),Memory.v13eStatus.succession.lead]
  }
  const room={energyAvailable:799,energyCapacityAvailable:900,controller:{level:6}}
  const [cost,lead]=spawn()
  assert.equal(cost,700)
  room.energyAvailable=800
  assert.equal(spawn()[0],800)
  room.energyAvailable=900
  assert.equal(spawn()[0],900)
  assert(spawn()[1]>lead)
  Memory.v13eStatus.sustain={reserve:600}
  assert.equal(spawn()[0],700)
})
test('pack requires complete C7/C8 pairs, exact script, receipts and withdrawal response',()=>{
  const c=release()
  const read=k=>{
    const b=k.startsWith(c.version)?c:prior,cold=k.endsWith('cold')
    return {version:b.version,code:hash(JSON.stringify(b.modules)),scenario:cold?'cold':'contact',limit:1800,
      engine:'test',route:cold?'E53N16':'E52N17',orders:[[1,'rm',null,400,true]],
      frames:[{tick:1800,extensions:10,capacity:800,local:100,north:300,west:500,south:500,
        upgrades:50,spawn:400,pilot:400,afterSpawn:500}],first:{second:100,repaid:500,stop:750}}
  }
  assert.equal(verify(c,read).length,2)
  for(const change of [d=>d.code='x',d=>d.frames[0].extensions=12,d=>d.first.stop=800,d=>d.orders=[]])
    assert.throws(()=>verify(c,k=>{const d=read(k);change(d);return d}))
})
