'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {breed,genes,score,first,select}=require('./genes.cjs')
const sides=[...first,{name:'E'}].map(({name},i)=>({version:name,score:100-i,upgrades:90-i,denied:0,delivered:0,military:0,losses:0,tail:10}))
const games=[0,1,2,3].map(j=>({sides:sides.map((x,i)=>({...x,seat:(i+j)%4}))}))
test('no skirmishes is neutral, all scores add to one',()=>{
  assert(Math.abs(score(sides).reduce((a,b)=>a+b)-1)<1e-9)
  assert.equal(select(games)[0].version,'Raider')
  assert.throws(()=>select(games.slice(1)))
  assert.throws(()=>select([games[0],games[0],games[2],games[3]]))
})
test('carry forward an elite, never cross the control, mutate within bounds',()=>{
  const table=select(games)
  table.unshift(table.pop())
  for(let n=0;n<100;n++){
    const result=breed(1,first,table,n)
    assert.deepEqual(result,breed(1,first,table,n))
    assert.deepEqual(result[0],first[0])
    assert.equal(new Set(result.map(c=>Object.keys(genes).map(k=>c[k]).join(','))).size,3)
    for(const row of result)for(const [key,[lo,hi]] of Object.entries(genes)){
      assert(lo<=row[key]&&row[key]<=hi)
      if(hi!==1)assert(Number.isInteger(row[key]))
    }
  }
})
test('the training champion still faces the original E hash',()=>{
  const ref=require('../four/challenge.lock.json')[0].normalized[0]
  const {candidates,jobs}=require('./generation0.json')
  assert.deepEqual(candidates,first)
  assert(jobs.every(r=>r.normalized[3]===ref))
})
