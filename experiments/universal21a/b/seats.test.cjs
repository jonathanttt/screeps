'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {prepare}=require('./seats.cjs')
const old=require('../tri/seats.cjs')
const seeds=[826738,146581,702912,966945]
const planOf=m=>JSON.parse(m.plan.slice('module.exports='.length))
function exits(t){
  const sides=[]
  if(t.slice(0,50).includes('0'))sides.push(-3)
  if(t.match(/.{50}/g).some(row=>row[0]==='0'))sides.push(-1)
  if(t.match(/.{50}/g).some(row=>row[49]==='0'))sides.push(1)
  if(t.slice(2450).includes('0'))sides.push(3)
  return sides
}
test('A reproduces the original seed, map and code for all seats',()=>{
  for(let i=0;i<3;i++){
    const prev=old.prepare(i,true),a=prepare(11989,i,'A')
    assert.deepEqual(a.world,prev.world)
    assert.deepEqual(a.modules,prev.modules)
    assert.deepEqual(a.players.map(p=>p.hash),prev.players.map(p=>p.hash))
  }
})
test('four distinct maps, three mirrored homes, six direct central-source routes per map',()=>{
  const unique=new Set()
  for(const seed of seeds){
    const rounds=[0,1,2].map(r=>prepare(seed,r,'A'))
    const {world}=rounds[0]
    unique.add(world.terrain[4])
    assert.equal(world.coords[4].length,2)
    for(const [j,t] of world.terrain.entries()){
      assert.deepEqual(exits(t),({1:[3],3:[1],4:[-3,-1,1],5:[-1]})[j]||[])
    }
    for(let i=0;i<3;i++){
      assert.deepEqual(rounds[i].world,world)
      const versions=rounds.map(r=>r.players[i].version)
      assert.deepEqual(versions.sort(),['V10','V18.C','V21.A'])
      const r=rounds.find(g=>g.players[i].version==='V10'),p=planOf(r.modules[i])
      const room=r.players[i].room
      assert.deepEqual(p.rooms,[world.rooms[room],world.rooms[4]])
      assert.deepEqual(p.spawn,world.spawns[i])
      assert.deepEqual(p.coords,[world.coords[room],world.coords[4]])
      for(const f of [2,3]){
        const path=p.routes[f]
        assert.deepEqual(path[0],[0,...world.spawns[i]])
        const [end,x,y]=path.at(-1),[sx,sy]=world.coords[4][f-2]
        assert.equal(end,1)
        assert.equal(Math.max(Math.abs(sx-x),Math.abs(sy-y)),1)
        assert.equal(p.fieldGates[f].length,1)
        assert.equal(path.length-2,p.steps[f])
      }
    }
  }
  assert.equal(unique.size,seeds.length)
})
test('blind variants receive no map input, preplanned variants receive V10 static geometry for the same seat',t=>{
  const policy=require('./policy.cjs'),seed=seeds[0]
  const a=prepare(seed,0,'A'),v10=prepare(seed,1,'A')
  const expected=planOf(v10.modules[1])
  const all=[]
  t.mock.method(policy,'install',(modules,variant,intel)=>{
    all.push(variant)
    if('BDF'.includes(variant)){
      assert.deepEqual(intel.plan,expected)
      assert.deepEqual(intel.rooms,[{name:expected.rooms[1],sources:expected.coords[1],controller:expected.controllers[1]}])
    }else assert.equal(intel,null)
    return modules
  })
  for(const v of 'BCDEF'){
    const r=prepare(seed,0,v)
    assert.deepEqual(r.world,a.world)
    assert.deepEqual(r.modules,a.modules)
    assert.equal(r.players[1].variant,v)
  }
  assert.deepEqual(all,[...'BCDEF'])
})
test('changing only the seed changes the compiled candidate only when static intel is enabled',()=>{
  for(const variant of 'ABCDEF'){
    const a=prepare(seeds[0],0,variant)
    const b=prepare(seeds[1],0,variant)
    const [baseline,candidate,rival]=a.players
    assert.equal(baseline.hash,b.players[0].hash)
    assert.equal(candidate.hash===b.players[1].hash,'ACE'.includes(variant))
    assert.notEqual(rival.hash,b.players[2].hash)
  }
})
