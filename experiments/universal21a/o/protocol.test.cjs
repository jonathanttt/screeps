'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {match,hash}=require('./match.cjs')
const prev=require('../l/match.cjs'),draft=require('./draw.json')
test('N seeds retained in order, same evaluation',()=>{
 const old=require('../n/protocol.json').maps
 assert.equal(new Set(draft.seeds).size,10)
 assert.deepEqual(draft.seeds,old.map(m=>m.seed))
 const {scores}=require('./audit.cjs')
 const a={players:['V10','V18.C','V21.A'].map(version=>({version})),cost:[100,119,120].map(upgrade=>({upgrade})),ledger:Array(3).fill(Object.fromEntries('spawnEnergy extensionEnergy creepEnergy storageEnergy towerEnergy otherEnergy roadValue extensionValue towerValue storageValue otherBuilt creepValue spawningValue'.split(' ').map(k=>[k,0])))}
 assert.equal(scores(a).passed,true)
 a.cost[1].upgrade=120
 assert.equal(scores(a).passed,false)
 assert.deepEqual(scores(a),require('../l/audit.cjs').scores(a))
})
test('All seats preserve V10 and all neutral terrain. Combat sees only the current player view.',()=>{
 for(const i of [0,1,2]){
  const a=match(69525677,i),b=prev.match(69525677,i,'L')
  assert.deepEqual(a.world,b.world)
  for(const [j,p] of a.players.entries()){
   assert.deepEqual(p.spawn,b.players[j].spawn)
   const modules=a.modules[j]
   assert.equal(hash(modules),p.hash)
   if(p.version==='V10')assert.deepEqual(modules,b.modules[j])
   else {
    assert(modules.main.includes("...require('localSight')()"))
    assert(!modules.main.includes('"victim":'))
    for(const src of Object.values(modules))new Function('module','exports','require',src)
   }
  }
 }
})
test('Published draws regenerate from their exact inputs',{skip:!fs.existsSync(__dirname+'/protocol.json')},()=>{
 const p=require('./protocol.json')
 assert.deepEqual(p.maps.map(m=>m.seed),draft.seeds)
 for(const [i,m] of p.maps.entries()){
  assert.equal(m.rotation,i%3)
  const r=match(m.seed,m.rotation)
  assert.deepEqual(r.modules.map(hash),m.programs)
  const prior=require('../n/protocol.json').maps[i]
  assert.deepEqual(m.starts,prior.starts)
  assert.equal(m.terrain,prior.terrain)
  for(const [j,h] of m.programs.entries())assert.equal(h!==prior.programs[j],j===r.candidate)
  assert.equal(hash(r.world.terrain),m.terrain)
 }
})
