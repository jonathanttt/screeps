'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {flood}=require('./flow'),{station,relay}=require('./hub')
const {prepare}=require('./plan.cjs')
test('weighted multi-source routing, walls, unreachable cells and no row wrap',()=>{
  const c=new Uint8Array(2500)
  for(const i of [0,1,2,3,4,49,50,51,52,54,200])c[i]=2
  c[1]=10
  const d=flood(c,[0,4])
  assert.equal(d[2],4)
  assert.equal(d[54],2)
  assert.equal(d[200],65535)
  assert.equal(d[49],65535)
  assert.equal(d[5],65535)
  assert.equal(flood(c,[0])[2],4)
})
test('station respects short routes and room borders',()=>{
  const route=Array.from({length:24},(_,i)=>[0,i,20])
  assert.equal(station(route.slice(0,9),'0'.repeat(2500)),null)
  assert.deepEqual(station(route,'0'.repeat(2500)),{x:12,y:20})
})
test('no ping-pong, double use or partial transfer',()=>{
  global.RESOURCE_ENERGY='energy';global.OK=0;global.Memory={}
  const truck=n=>({pos:{x:12,y:20,isNearTo:()=>true},room:{name:'A'},
    ticksToLive:100,memory:{field:2,out:!!n},store:{energy:n,getFreeCapacity(){return 150-this.energy}},
    transfer(t){t.store.energy+=this.store.energy;this.store.energy=0;return OK}})
  const a=truck(150),b=truck(0),c=truck(100),h=[null,null,{x:12,y:20}]
  assert.deepEqual(relay([a,b,c],h,'A'),[c])
  assert.equal(b.store.energy,150)
  assert.equal(relay([a,b],h,'A').length,2)
  assert.equal(Memory.relays,1)
  b.store.energy=0;b.memory.out=false
  assert.equal(relay([c,b],h,'A').length,0)
  assert.equal(Memory.relays,2)
})
test('all seven maps preserve plans, base AI and symmetric variant modules',()=>{
  const {ids,parse}=require('../v9/cases.cjs')
  assert.equal(ids.length,7)
  for(const id of ids){
    const {seed,mode}=parse(id)
    const original=require('../v9/grid.cjs').prepare(seed,mode)
    for(const v of ['base','flow','hub','both']){
      const {players,modules}=prepare(seed,mode,v)
      assert.deepEqual(players,original.players)
      if(v==='base')assert.deepEqual(modules,original.modules)
      for(const key of Object.keys(modules[0])){
        if(key!=='plan')assert.equal(modules[0][key],modules[1][key])
        new Function('module','require',modules[0][key])
      }
    }
  }
})
