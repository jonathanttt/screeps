'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict'),vm=require('node:vm')
const {match}=require('./scenarios.cjs')
const K=require('./match.cjs')
for(const [i,seed] of K.seeds.entries()){
 test('same world, V10 and candidate code under all pressures on '+seed,()=>{
    const standard=K.match(seed,i,'K')
    const a=standard.players.findIndex(p=>p.version==='V18.C')
    const v=standard.players.findIndex(p=>p.version==='V10')
    for(const bot of ['K','Press','Block']){
      const m=match(seed,i,bot+'_standard')
      for(const mod of Object.values(m.modules[m.candidate]))new vm.Script(mod)
      assert.deepEqual(m.modules[a],standard.modules[a])
      const q=match(seed,i,bot+'_none'),z=match(seed,i,bot+'_strong')
      assert(!q.pressure&&z.pressure&&m.pressure)
      assert.deepEqual(q.modules[a],require('../h/match.cjs').match(seed,i,'H2').modules[a])
      assert.deepEqual({...z.modules[a],main:z.modules[a].main.replace('Math.floor((now-4000)/800)','Math.floor((now-4000)/1600)')},m.modules[a])
      for(const r of [m,q,z]){
        assert.deepEqual(r.modules[r.candidate],m.modules[m.candidate])
        assert.deepEqual(r.modules[v],standard.modules[v])
        assert.deepEqual(r.players.map(p=>[p.version,p.room,p.spawn]),standard.players.map(p=>[p.version,p.room,p.spawn]))
        assert.deepEqual(r.world.terrain,standard.world.terrain)
      }
    }
 })
}
