'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {spec,jobs,drift}=require('./replica.cjs')
test('scheduling experiment isolates paths and compares physical states independently of IDs and DB row order',()=>{
  const {jobs,project}=require('./schedule-probe.cjs')
  assert.equal(new Set(jobs().map(j=>j.done)).size,4)
  const a={name:'one',x:1,_id:'a',user:0},b={name:'two',x:5,user:1}
  const player=o=>o.user
  assert.deepEqual(project([a,b],player),project([b,{...a,_id:'c'}],player))
  assert.notDeepEqual(project([a,b],player),project([b,{...a,x:2}],player))
})
test('historical matrix uses each home three times per group, with exact champion totals',()=>{
  const rows=require('./rotation-results.json')
  assert.equal(rows.length,96)
  const won=g=>g.series[3].score>g.rival
  assert.equal(rows.filter(won).length,24)
  for(let i=0;i<8;i++){
    const games=rows.filter(g=>g.index===i)
    assert.equal(games.length,12)
    for(const p of ['Pace','Harbor','Dividend'])assert.equal(games.filter(g=>g.player===p).length,3)
    if([1,3,4,7].includes(i))assert.equal(games.filter(won).length,0)
  }
})
const {step}=require('./itinerary-policy.js')
const {accountDelay}=require('./capital-report.cjs')
test('duplicate runs keep code and ID, isolate results and reject unbounded labels',()=>{
  for(const {done,args:[,i,v,label]} of jobs()){
    const j=require('./pursuit-'+v+'-lock.json').find(x=>x.index===i)
    assert.deepEqual(require('./pursuit.cjs').build(i,v).job,j)
    const file=require('./pursuit.cjs').file(j.id)
    assert.equal(done.replace(/check1[\\/]/,''),file)
    assert.notEqual(done,file)
    assert.throws(()=>spec('../'+label,v,i))
    assert.throws(()=>spec(label,'Probe',i))
  }
})
test('economic series can diverge before orders without a change in timing',()=>{
  const a={frames:[{tick:50,scores:[{upgrades:10,remoteHarvest:1}],flow:[{delivered:0}],
    ledger:[{liquid:5,creepValue:5,spawningValue:0,builtValue:0}]}],pursuit:{orders:[{tick:33,role:'m',cost:300}]}}
  const b=structuredClone(a)
  a.pursuit.orders[0].line='db-a'
  b.pursuit.orders[0].line='db-b'
  b.frames[0].ledger[0].liquid++
  assert.equal(drift(a,b,0).order,null)
  assert.equal(drift(a,b,0).sample.tick,50)
  b.pursuit.orders.push({tick:80,role:'c',cost:200})
  assert.equal(drift(a,b,0).order.tick,80)
})
test('let a bidder wait, count only confirmed purchases in the window',()=>{
  const orders=[{tick:5900,role:'u'},{tick:6010,role:'u'}]
  const delayed={ticks:2,first:6009,skipped:{rc:2},spentOn:{u:1,wait:1}}
  const d={recorded:20000,delayed}
  assert.equal(accountDelay(d,orders),delayed)
  assert.throws(()=>accountDelay(d,orders.slice(0,1)))
  delayed.first=6000
  assert.throws(()=>accountDelay(d,orders))
})
test('scout follows two exits, returns even when visibility expires and stays home on recall',()=>{
  const m={},rooms={A:{seen:4},B:{seen:0}},paths={A:['H','A'],B:['H','A','B']}
  const go=(room,now,recall=false)=>step(m,room,'H',paths,rooms,now,recall,'B')
  assert.equal(go('H',20),'A')
  assert.equal(go('A',40),'B')
  rooms.B.seen=60
  assert.equal(go('B',60),'A')
  delete paths.B
  assert.equal(go('A',80),'H')
  assert.equal(go('H',90,true),undefined)
  assert.equal(m.march,undefined)
})
test('scout aborts on new hostile, recall, sight by ally or timeout',()=>{
  for(const reason of ['threat','recall','seen','timeout']){
    const m={},r={A:{seen:1},B:{seen:0}},p={B:['H','A','B']}
    assert.equal(step(m,'H','H',p,r,10,false,'B'),'A')
    if(reason==='threat')r.A.threat=1
    if(reason==='seen')r.B.seen=11
    assert.equal(step(m,'A','H',p,r,reason==='timeout'?160:11,reason==='recall',null),'H')
  }
})
test('Itinerary changes only economic scouting modules in both phases',()=>{
  for(const j of require('./pursuit-Itinerary-lock.json')){
    const {build}=require('./pursuit.cjs'),a=build(j.index,'Dry'),b=build(j.index,'Itinerary')
    assert.deepEqual(b.job,j)
    const before=a.r.modules[j.seat],after=b.r.modules[j.seat]
    assert.deepEqual(Object.keys(after).filter(k=>after[k]!==before[k]).sort(),['he_u18remote','itinerary','u18remote'])
  }
})
