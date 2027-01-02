'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const policy=require('./marshal-policy.js')
function world(){
  Object.assign(globalThis,{Memory:{v13e:{},press:{book:{south:{mine:{work:4,count:8,at:90},guards:0}}}},
    Game:{time:100,rooms:{}},BODYPART_COST:{move:50,ranged:150,heal:250},
    ATTACK:'attack',RANGED_ATTACK:'ranged',MOVE:'move',WORK:'work',FIND_MY_CREEPS:1,FIND_HOSTILE_CREEPS:2})
  policy.begin()
}
function troop(x,parts,energy=0){
  return {memory:{remote:true},store:{energy},pos:{x,getRangeTo:t=>Math.abs(t.pos.x-x)},
    getActiveBodyparts:p=>parts[p]||0,fatigue:0}
}
function order(ok=true){
  const log=[]
  policy.offer({press:true,v21i:'raid',target:'south'},['move','ranged','move','heal'],()=>{log.push('south');return ok})
  policy.offer({v21i:'escort',target:'north'},['move','ranged'],()=>{log.push('north');return true})
  policy.finish()
  policy.finish()
  return log
}
test('one military charge, no pending orders carry over',()=>{
  world()
  assert.deepEqual(order(),['south'])
  assert.equal(Memory.marshal.cost,500)
  assert.equal(Memory.marshal.why,'raid-mine')
  Game.time++
  policy.finish()
  assert.equal(Memory.marshal.tick,100)
  Memory.v13e.lastSpawn=101
  assert.deepEqual(order(),[])
})
test('spawn failure releases slot to the alternative',()=>{
  world()
  assert.deepEqual(order(false),['south','north'])
  assert.equal(Memory.marshal.cost,200)
  assert.equal(Memory.marshal.winner,'block')
})
test('loaded civilian under threat wins until escort can intercept',()=>{
  world()
  const guard=troop(11,{move:1,ranged:1}),truck=troop(1,{move:2},350),enemy=troop(5,{attack:1,move:1})
  Game.rooms.north={find:k=>k===1?[truck,guard]:[enemy]}
  guard.fatigue=8
  assert.deepEqual(order(),['north'])
  assert.equal(Memory.marshal.risk,350)
  guard.fatigue=0
  assert.deepEqual(order(),['south'])
  assert.equal(Memory.marshal.covered,1)
  enemy.pos.x=2
  truck.store.energy=0
  assert.equal(policy.exposure(Game.rooms.north).risk,0)
  truck.getActiveBodyparts=p=>+(p==='work')
  assert.deepEqual(order(),['north'])
  assert.equal(Memory.marshal.workers,1)
})
test('do not fund harassment on obsolete or protected mines',()=>{
  world()
  const b=Memory.press.book.south
  for(const v of [{protected:true},{guards:2},{mine:{at:-26,count:6,work:5}},{mine:{at:99,count:3,work:5}}])
    assert.equal(policy.industry({...b,...v},100),0)
  b.protected=true
  assert.deepEqual(order(),['north'])
})
test('Hunt values multiple confirmed sites operated by the same opponent',()=>{
  world()
  const b=Memory.press.book.south
  b.operator='blue'
  const base=policy.rank(b,100)
  Memory.press.book.west={...b,operator:'red'}
  assert.equal(policy.rank(b,100),base)
  Memory.press.book.west.operator='blue'
  assert(policy.rank(b,100)>base)
  assert.equal(policy.rank(b,216),0)
})
test('patch is opt-in, strict and keeps orders inside deferred calls',()=>{
  const {r,job}=require('./pursuit.cjs').build(4,'Charter')
  const old=require('./sentry.cjs').patch(r.modules[job.seat],'Medic')
  const {patch}=require('./spawn-slot.cjs')
  assert.equal(patch(old,'Original'),old)
  for(const mode of ['Marshal','Hunt']){
    const m=patch(old,mode)
    assert.equal(m.press.includes('.identify('),mode==='Hunt')
    for(const k of ['press','block']){
      assert(m[k].indexOf('.offer(')>0)
      assert(m[k].indexOf('.offer(')<m[k].indexOf('sp.spawnCreep'))
      assert(m[k].indexOf('s.orders.push')>m[k].indexOf('sp.spawnCreep'))
    }
    assert.throws(()=>patch(m,mode))
  }
  assert(!old.marshal)
})
