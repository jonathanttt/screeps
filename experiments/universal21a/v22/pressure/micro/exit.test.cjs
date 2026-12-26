'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {withdraw,dangerCost}=require('./exit.js')
const {screen}=require('./commands.js')
test('two successful tower orders and a safe core are both necessary',()=>{
  const pos={x:15,y:15}
  const base={pos,room:{controller:{level:6,pos}}}
  const outside={pos:{x:23,y:16}}
  const close={pos:{x:18,y:13}}
  assert.equal(screen(base,[outside],[{code:0},{code:0}]),true)
  assert.equal(screen(base,[close],[{code:0},{code:0}]),false)
  assert.equal(screen(base,[outside],[{code:0},{code:-6}]),false)
})
test('risk overlay cannot open a wall or discount swamp fatigue',()=>{
  const store=new Map(),key=(x,y)=>x*50+y
  const matrix={clone:()=>({get:(x,y)=>store.get(key(x,y))||0,set:(x,y,v)=>store.set(key(x,y),v)})}
  const room={name:'W1N2',find:()=>[{x:27,y:49}],getTerrain:()=>({get:(x,y)=>y===39?1:y===40?2:0})}
  Object.assign(global,{Game:{map:{describeExits:()=>({5:'W1N1'})}},MOVE:'move',TERRAIN_MASK_WALL:1,TERRAIN_MASK_SWAMP:2,
    PathFinder:{search:()=>({path:[],incomplete:true})}})
  try{
    const c={room,getActiveBodyparts:()=>1,pos:{x:44,y:38}}
    const hostile={pos:{x:43,y:36},reach:3}
    assert.equal(withdraw(c,[hostile],{},matrix,'W1N1'),false)
    assert.equal(store.has(key(43,39)),false)
    assert.equal(store.get(key(43,40)),10+dangerCost(4,3))
    assert.equal(store.get(key(43,38)),2+dangerCost(2,3))
  }finally{
    for(const k of ['Game','MOVE','TERRAIN_MASK_WALL','TERRAIN_MASK_SWAMP','PathFinder'])delete global[k]
  }
})
