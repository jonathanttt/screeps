'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {plan,roster,summarize}=require('./atlas.cjs')
const {classify,target,priority}=require('./atlas-policy.js')
const {readFileSync}=require('node:fs')
function sandbox(){
  const Memory={},api={}
  new Function('module','Memory',readFileSync(require.resolve('./atlas-policy.js'),'utf8'))(api,Memory)
  return {Memory,...api.exports}
}
const book={A:{seen:980,risk:0,trade:0},B:{seen:970,risk:980,trade:720},C:{seen:-9999},D:{seen:-9999}}
test('only fresh visible observations identify uncontested adjacency',()=>{
  const {begin}=sandbox()
  const exits=x=>x==='A'?['Home','C']:['Home','D']
  const rooms={A:{controller:{}},B:{controller:{}},C:{controller:{owner:{}}}}
  const f=t=>begin('Home',['A','B'],book,rooms,exits,t)
  assert.equal(f(1000).A.kind,'shared')
  assert.equal(f(1000).B.kind,'unknown')
  rooms.D={controller:{}}
  assert.deepEqual(f(1001).B,{kind:'solo',owners:0,missing:0,hot:true,trade:false})
  delete rooms.D
  assert.equal(f(2202).B.kind,'unknown')
  assert.equal(classify(['A'],{},book,book,1000).A,undefined)
})
test('recon first visits a direct neighbor, then resolves blind edges without duplicating scouts',()=>{
  const find=(b,others=new Set())=>target('X',['X','A','C'],['A'],{A:{kind:'unknown',missing:1}},
    {A:['C']},{...b,X:{seen:-999}},others,1000)
  assert.equal(find({...book,A:{seen:-999}}),'A')
  assert.equal(find(book),'C')
  assert.equal(find(book,new Set(['C'])),'X')
})
test('re-ranking respects credit, replacements, threat, first truck and confirmed receipts',()=>{
  const {pick,receipt,Memory}=sandbox()
  Memory.atlas={labels:{A:{kind:'solo'},B:{kind:'shared'}},audit:{}}
  const choose=(rows,credit)=>rows.filter(b=>b.debit<=credit&&b.gain>0).sort((x,y)=>y.rank-x.rank)[0]
  const a={room:'A',role:'rm',gain:50,rank:120,debit:300},b={room:'B',role:'rm',gain:200,rank:260,debit:0}
  const rooms={A:{seen:990},B:{seen:980}}
  const f=(other=b,protect=false,credit=300)=>pick(choose,[a,other],credit,rooms,1000,protect)
  assert.equal(f().room,'A')
  assert.equal(f(b,true),b)
  assert.equal(f(b,false,100),b)
  assert.equal(f({...b,reason:'replace'}).room,'B')
  assert.equal(f({...b,role:'rc',d:{capacity:0}}).room,'B')
  assert.equal(priority(a,{kind:'solo',hot:true},rooms.A,1000),0)
  for(const x of [{foreign:true},{brake:1100},{until:1100},{seen:300}]){
    assert.equal(priority(a,{kind:'solo'},{...rooms.A,...x},1000),0)
  }
  const next=f()
  assert.equal(Memory.atlas.audit.paid,undefined)
  receipt({...next,at:1200,cost:300})
  assert.equal(Memory.atlas.audit.paid,1)
  assert.equal(Memory.atlas.audit.purchase.from,'B')
  assert.equal(Memory.atlas.audit.purchase.to,'A')
  assert.equal(a.rank,120)
})
test('the same Horizon runs across all seats and Atlas cannot pass with unspent bids',()=>{
  const jobs=plan()
  assert.deepEqual(jobs,require('./atlas-lock.json'))
  const rosterData=roster()
  for(const {m}of Object.values(rosterData))for(const key of ['u18remote','he_u18remote','block','atlas'])if(m[key])new Function(m[key])
  for(const key of ['u18remote','he_u18remote'])assert.equal(rosterData.Survey.m[key],rosterData.Horizon.m[key])
  const rows=jobs.flatMap(j=>j.versions.map((version,k)=>({version,seed:j.seed,seat:j.roles[k],growth:k+1,tail:k+1,
    delivered:100,upgrades:100,secured:100,other:100,survival:-50,atlasAudit:{changed:40}})))
  assert.deepEqual(summarize(rows).repeat,[])
  for(const r of rows)if(r.version==='Atlas')r.atlasAudit={paid:1,redirect:1}
  assert.deepEqual(summarize(rows).repeat,['Atlas'])
})
