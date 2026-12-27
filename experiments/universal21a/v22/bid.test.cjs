'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {quote,apply}=require('./bid.cjs')
const {ceiling,track}=quote()
const {truck}=require('./growth.cjs').policy()
const room={energyAvailable:650,energyCapacityAvailable:850}
test('a proven profitable gap can request the first 800, without spending it in advance',()=>{
  const offer=ceiling(room,{},'expand',null,10)
  assert.equal(truck(7,room.energyAvailable,600,200,true),7)
  assert.equal(truck(7,offer,600,200,true),8)
  assert.equal(truck(7,offer,550,200,true),7)
  assert.equal(truck(7,offer,600,200,false),7)
  assert.equal(ceiling({...room,energyCapacityAvailable:750},{},'expand',null,10),650)
  assert.equal(ceiling({energyCapacityAvailable:1200,energyAvailable:1100},{},'expand',null,10),1100)
  for(const j of [{due:'c'},{floor:true},{hold:true}])assert.equal(ceiling(room,j,'expand',null,10),650)
  for(const mode of ['emergency','rebuild','reserve','sprint','recover'])assert.equal(ceiling(room,{},mode,null,10),650)
})
test('an unfilled request releases after 25 continuous ticks and backs off for 50',()=>{
  let s
  for(let t=100;t<125;t++)s=track(s,t,800,650)
  assert.equal(ceiling(room,{},'economy',s,125),650)
  assert.equal(ceiling(room,{},'economy',s,174),650)
  assert.equal(ceiling(room,{},'economy',s,175),800)
  assert.equal(track(s,175,800,800),null)
})
test('the two Scale phases share the same isolated change',()=>{
  const {r}=require('../league/diagnostic/growth.cjs').build(729399555,0)
  const scale=r.modules[r.candidate],m=apply(scale),restored=apply(scale,true)
  assert.deepEqual(Object.keys(m).filter(k=>m[k]!==scale[k]).sort(),['he_u18remote','quote','u18remote'])
  for(const key of ['he_u18remote','u18remote','quote']){
    new Function('module','require',m[key])
    new Function('module','require',restored[key])
    if(key!=='quote')assert.match(restored[key],/cargo>0\?require\('quote'\)\.limit\(sp.room\):sp.room.energyAvailable/)
  }
})
