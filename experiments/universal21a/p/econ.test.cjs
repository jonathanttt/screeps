'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
require('./econ/package.test.cjs')
const {apply}=require('./economy.cjs')
const {price,choose,invest,review}=require('./econ/price.js')
const {match}=require('../l/match.cjs')
const base=match(69525677,0,'L'),original=base.modules[base.candidate],m=apply(original)
test('P compiles both phases, sharing scout logic and no preassigned source or route',()=>{
 for(const k of ['u18remote','he_u18remote','nPrice']){
  assert.doesNotMatch(m[k],/[WE]\d+[NS]\d+/)
  assert.doesNotThrow(()=>new Function(m[k]))
 }
 assert.notEqual(m.u18remote,original.u18remote)
 assert.equal(m.block,original.block)
 assert.equal(m.main,original.main)
})
test('Forecast discounts slow and dangerous work and rejects excess fleet',()=>{
 const args={cycle:90,steps:42,work:3,cargo:0,rate:5,stock:0,quality:.95,miner:450,truck:700,payload:350}
 const safe=price(args)
 assert(safe.startup>0&&safe.scale>0&&safe.collect<0)
 assert(price({...args,quality:.2}).startup<0)
 assert(price({...args,cycle:220}).startup<safe.startup)
 assert(price({...args,cargo:700}).scale<0)
 assert(price({...args,stock:950}).collect>0)
 assert(price({...args,rate:0}).startup<0)
})
test('Reinvestment ranks positive options within available receipts',()=>{
 const early={gain:1200,debit:0,rank:1},later={gain:1800,debit:450,rank:2}
 const rows=[early,later,{gain:-300,debit:0,rank:4}]
 assert.equal(choose(rows,0),early)
 assert.equal(choose(rows,449),early)
 assert.equal(choose(rows,450),later)
})
test('dry routes wait for three travel cycles, pause, redirect once and retry with backoff',()=>{
 const s={},a={back:10000,cycle:200},b={back:1200}
 const bid={room:'a',at:100,cost:650,role:'rm'}
 invest(s,a,bid)
 review(s,'a',a,749)
 assert.equal(s.stops,undefined)
 review(s,'a',a,750)
 assert.equal(s.stops,1)
 assert.equal(s.stop.reason,'dry')
 const end=a.until
 invest(s,b,{room:'b',cost:450,at:751,role:'rm'})
 invest(s,b,{room:'b',cost:700,at:774,role:'rc'})
 assert.equal(s.redirects,1)
 assert.equal(s.shifted,450)
 assert.equal(s.shift.from,'a')
 assert.equal(s.shift.to,'b')
 review(s,'a',a,end)
 assert(!a.until&&!a.period)
 invest(s,a,{...bid,at:end})
 review(s,'a',a,end+650)
 assert.equal(s.stops,2)
 assert.equal(a.until-end-650,2*(end-750))
})
test('partial repayments and late cash in transit can release a pause',()=>{
 const s={},a={back:300,cycle:90}
 invest(s,a,{room:'a',cost:1200,at:1})
 a.back+=520
 review(s,'a',a,600)
 assert(!a.until)
 review(s,'a',a,1010)
 assert.equal(s.stop.reason,'loss')
 assert.equal(s.stop.back,520)
 a.back+=680
 review(s,'a',a,1100)
 assert(!a.until&&!a.period&&!a.strikes)
 invest(s,{back:0},{room:'b',cost:650,at:1100})
 assert(!s.redirects)
})
function fixture(prefix){
 const target='W3N2',home='W3N3',id='abc'
 const sp={room:{name:home,energyCapacityAvailable:450,energyAvailable:450},owner:{username:'home'},spawnCreep:function(body,name){this.spawning={name};return 0}}
 const seen={seen:501,paid:10000,back:0,checked:501,path:[home,target],source:{id,cost:40,steps:38}}
 const memory={v13e:{outposts:{home,rooms:{[target]:seen},delivered:0,spent:10000,reinvest:0}},v13eStatus:{decision:{remote:'open'}},v21i:{j:{}}}
 const game={time:502,rooms:{},creeps:{scout:{memory:{role:'recon'}}},map:{describeExits:k=>k===home?{1:target}:{}}}
 const crew=['m','m','c','w'].map(role=>({room:sp.room,memory:{role},ticksToLive:400}))
 const env={Game:game,Memory:memory,RESOURCE_ENERGY:'energy',MOVE:'m',CARRY:'c',WORK:'w',OK:0,
  BODYPART_COST:{m:50,c:50,w:100},HARVEST_POWER:2,CARRY_CAPACITY:50,FIND_HOSTILE_CREEPS:'hc'}
 const testRequire=k=>k==='nPrice'?{price,choose,invest,review}:k==='leanBank'?{body(){}}:k==='fBudget'?{
  watch(){},credit(){},offer(memory,body,d,commit){commit()}}:{}
 const module={exports:{}}
 new Function('require','module',...Object.keys(env),m[prefix+'u18remote'])(testRequire,module,...Object.values(env))
 const run=()=>module.exports.run(sp,{coords:[[[12,13],[10,9]]]},crew)
 return {game,memory,run,seen,crew,target,sp}
}
for(const prefix of ['','he_']){
 test(prefix+'paused room keeps sight and ledger but ends new spending and replacement bids',()=>{
  const f=fixture(prefix)
  f.seen.period={paid:1000,base:0,at:1}
  f.run()
  const s=f.memory.v13e.remoteStatus
  assert.equal(s.n.sites[0].state,'pause')
  assert.equal(s.n.stops,1)
  assert(s.n.sites[0].until>f.game.time)
  assert.equal(s.fleetD.length,0)
  assert(!f.sp.spawning)
 })
 test(prefix+'no blind investment, prior scout spend cannot prevent first trial',()=>{
  const f=fixture(prefix)
  f.seen.seen=0;f.run()
  assert.equal(f.memory.v13e.remoteStatus.n.last,null)
  f.seen.seen=501;f.run();f.game.time++;f.run()
  const n=f.memory.v13e.remoteStatus.n
  assert.equal(n.last.role,'rm')
  assert.equal(n.reinvest,0)
  assert.equal(n.paid,10450)
  assert(n.last.gain>0)
 })
 test(prefix+'overwritten orders cost zero and inaccessible scans stay visible',()=>{
  const f=fixture(prefix)
  f.run()
  f.sp.spawning.name='replacement'
  f.game.time++
  f.game.map.describeExits=()=>({})
  f.run()
  const n=f.memory.v13e.remoteStatus.n
  assert.equal(n.paid,10000)
  assert.equal(n.last,null)
  assert.equal(n.seen,1)
  assert.equal(n.sites[0].state,'transit')
 })
 test(prefix+'only actual cargo unloaded gets credited on a later tick',()=>{
  const f=fixture(prefix)
  f.crew.push({memory:{v13e:true,remote:true,role:'rc',target:f.target,line:'alternate',arrived:320},store:{energy:120},my:true,spawning:true})
  f.run();f.game.time++;f.run()
  const n=f.memory.v13e.remoteStatus.n
  assert.equal(n.back,200)
  assert.equal(n.reinvest,200)
  f.game.time++;f.memory.v21i.j.floor=true
  f.run()
  assert.equal(f.memory.v13e.remoteStatus.n.back,200)
  assert.equal(f.memory.v13e.remoteStatus.n.paid,n.paid)
 })
}
