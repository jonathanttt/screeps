'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {monitor}=require('./combat.cjs')
test('count one shooter per tick and HP gains once per ally, ignoring overheal and enemy movement',()=>{
  const step=monitor()
  const C={EVENT_HEAL:6,EVENT_ATTACK:7,EVENT_ATTACK_TYPE_RANGED:2,EVENT_ATTACK_TYPE_RANGED_MASS:3}
  const tick=(hp,x,log)=>step({C,all:['a','b','c','d'].map((_id,i)=>({
    _id,type:'creep',i:i<2?0:1,x:i===0?x:10+i,y:10,room:'r',hits:i===1?hp:100
  })),owner:o=>o.i,logs:[JSON.stringify(log)]})
  const event=(event,objectId,targetId)=>({event,objectId,data:{targetId,attackType:3,amount:12}})
  tick(75,10,[])
  const events=[event(7,'a','c'),event(7,'a','d'),event(6,'a','b'),event(6,'b','b'),event(6,'tower','b')]
  tick(95,9,events)
  const s=tick(100,9,events)[0]
  assert.deepEqual(s,{salvos:2,self:2,support:2,dual:2,withdraw:1,netHpGained:25})
})
