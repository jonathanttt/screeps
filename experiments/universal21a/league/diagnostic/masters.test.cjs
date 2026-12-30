'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {plan,select,roster,summarize}=require('./masters.cjs')
test('no discretion in picking Wing or Civil after both maps finish',()=>{
 const map=(growth,tail)=>({table:[{version:'Civil',growth:100,tail:10},{version:'Wing',growth,tail}]})
 assert.equal(select([map(98,20),map(101,20)]),'Civil')
 assert.equal(select([map(101,10),map(99,11)]),'Wing')
 assert.equal(select([map(101,10),map(99,10)]),'Civil')
 assert.throws(()=>select([map(130,12)]))
})
test('every finalist reuses the exact code and the two victories must belong to one entrant',()=>{
 for(const v of ['E','C','O','Counter+'])assert.deepEqual(Object.keys(roster(v,'Civil')),[v,'Civil','Picket','Corsair'])
 const jobs=plan(roster('E','Wing')),versions=jobs[0].versions
 assert.equal(new Set(jobs.map(j=>j.seed)).size,2)
 assert.equal(new Set(jobs.map(j=>j.id)).size,8)
 const rows=jobs.flatMap(j=>versions.map((version,i)=>({version,seed:j.seed,rotation:j.rotation,
  seat:j.roles[i],growth:i===2?120:100,tail:i===2?11:10,delivered:9000,military:1000,
  upgrades:7000,survival:-100,rest:2500})))
 assert.deepEqual(summarize(rows,versions).byTwenty,['Picket'])
 rows.at(-2).survival=-120
 assert.deepEqual(summarize(rows,versions).repeat,[])
 rows.at(-2).survival=-100
 rows.at(-1).growth=200
 rows.at(-1).tail=20
 const result=summarize(rows,versions)
 assert.deepEqual(result.maps.map(r=>r.passes),[['Picket'],['Corsair']])
 assert.deepEqual(result.repeat,[])
})
