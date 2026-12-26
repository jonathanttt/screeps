'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const {prepare}=require('./plan.cjs')
function fixture(){
  const module={exports:{}},Game={time:17},Memory={}
  const part=(id,x,n)=>({id,pos:{x},store:{getFreeCapacity:()=>n},structureType:'extension'})
  const near=part('near',3,50),far=part('far',9,50)
  const sp={...part('spawn',0,0),room:{find:(k,opts)=>[near,far].filter(opts.filter)}}
  const units=[],calls=[]
  const add=x=>{
    const memory={}
    const tr={memory,pos:{getRangeTo:o=>Math.abs(tr.x-o.pos.x),isNearTo:o=>Math.abs(tr.x-o.pos.x)<=1},
      x,store:{energy:300},transfer(o,k,n){calls.push([o.id,n]);return 0}}
    units.push(tr);return tr
  }
  vm.runInNewContext(prepare(41019,'open','v13steady').modules[0].delivery,
    {Game,Memory,module,RESOURCE_ENERGY:'energy',FIND_MY_STRUCTURES:1,STRUCTURE_EXTENSION:'extension',OK:0})
  const send=(t,used=new Set())=>module.exports.dispatch(t,sp,()=>{},used,100)
  return {Game,Memory,add,send,near,far,sp,calls}
}
test('a 300-energy truck claims 50 per extension; two trucks can supply both',()=>{
  const {Game,Memory,add,send,calls}=fixture(),a=add(0),b=add(0),used=new Set()
  assert.equal(send(a,used).amount,50)
  assert.equal(send(b,used).amount,50)
  assert.equal(a.memory.refill,'near')
  assert.equal(b.memory.refill,'far')
  Game.time++
  b.x=3
  send(b)
  assert.equal(b.memory.refill,'far')
  b.x=8;Game.time+=5
  const res=send(b)
  assert.equal(res.empty,false)
  assert.equal(b.memory.refill,undefined)
  assert.deepEqual(calls,[['far',50]])
  assert.equal(Memory.extCharged,50)
})
test('a full destination is released and unreachable reservations time out',()=>{
  const {Game,near,send,add}=fixture(),tr=add(0)
  send(tr);near.store.getFreeCapacity=()=>0
  Game.time++
  send(tr)
  assert.equal(tr.memory.refill,'far')
  Game.time=tr.memory.refillEnd
  assert.equal(send(tr),null)
  assert.equal(tr.memory.refill,undefined)
  assert.equal(send(add(0)).amount,50)
})
test('both sides keep early construction until 700 and switch together',()=>{
  for(const seed of [41019,11989,59366]){
    const {modules}=prepare(seed,'open','v13steady')
    assert(modules[0].infra.includes('sp.room.energyCapacityAvailable<700'))
    assert(modules[0].scale.includes('if(level<3||cap<700)return null'))
    assert(modules[0].adaptive.includes('need-=res.amount'))
    for(const [k,v] of Object.entries(modules[0]))if(k!=='plan')assert.equal(v,modules[1][k])
  }
})
