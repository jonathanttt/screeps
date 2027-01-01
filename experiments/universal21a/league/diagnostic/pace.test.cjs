'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const pace=require('./pace.cjs'),price=require('./pace-policy.js')
const offer={price:700,bank:530,reason:'advance',safe:true,protected:false,contested:false,
  now:8043,last:8040,proven:true,runway:480,cycle:150,work:8,capacity:650,gain:945}
test('sustained production, a full CARRY of missing throughput and an expiring reservation',()=>{
  const a=price(offer)
  assert.deepEqual(a,{pairs:5,cost:500,gain:675,gap:850,reserved:true})
  for(const reason of ['scale','replace'])assert.deepEqual(price({...offer,reason}),a)
  assert.equal(price({...offer,capacity:1451}),'covered')
  assert.equal(price({...offer,capacity:1450}).gap,50)
  assert.equal(price({...offer,capacity:750,work:3,cycle:132,runway:0}),'covered')
  assert.equal(price({...offer,capacity:800,runway:180}).reserved,true)
  assert.equal(price({...offer,capacity:800,runway:179}),'covered')
  assert.equal(price({...offer,capacity:900,work:3}),'covered')
  assert.equal(price({...offer,capacity:500,runway:0}).reserved,false)
})
test('never override another project, a fully funded bid or a home or risk decision',()=>{
  for(const patch of [{reason:'package'},{reason:'collect'},{bank:700},{bank:449},{price:400,bank:299},{gain:0}])
    assert.equal(price({...offer,...patch}),'budget')
  for(const patch of [{safe:false},{contested:true},{protected:true}])
    assert.equal(price({...offer,...patch}),'unsafe')
  for(const patch of [{last:7742},{last:undefined},{proven:false}])
    assert.equal(price({...offer,...patch}),'receipts')
  assert.equal(price({...offer,bank:450,last:7743}).pairs,4)
})
test('repeat eligibility is not a second purchase and unloaded cargo is separate',()=>{
  const observe=pace.tracker(0),m={creeps:{a:{pace:{reason:'advance',wanted:700,reserved:true}}},v13eStatus:{}}
  const c={type:'creep',name:'a',_id:'1',spawning:true,body:Array(10).fill({type:'carry'})}
  const step=tick=>{
    const switchI={league:[{}]}
    observe({all:[c],owner:()=>0,tick,mem:[m],switchI,C:{BODYPART_COST:{carry:50}}})
    return switchI.league[0].pace
  }
  m.v13eStatus.remote={tick:1,pace:{stage:'fit'}}
  step(1)
  step(2)
  c.spawning=false
  m.v13e={outposts:{paceIncome:{advance:190}}}
  const a=step(50)
  assert.deepEqual([a.first,a.fit,a.count,a.paid,a.wanted,a.advance,a.advancePaid,a.reserved,a.returned],[1,1,1,500,700,1,500,1,190])
})
test('both phases use the same sizing, controls preserved, no reused four-player test seed',()=>{
  const jobs=pace.plan()
  assert.deepEqual(jobs,require('./pace-lock.json'))
  const m=pace.roster().Pace.m
  for(const k of ['u18remote','he_u18remote']){
    assert.match(m[k],/const plan=require\('pace'\)/)
    new Function(m[k])
  }
  const fs=require('node:fs')
  const history=fs.readdirSync(__dirname).filter(n=>n.endsWith('-lock.json')&&n!=='pace-lock.json'&&!n.startsWith('fork-'))
  for(const file of history){
    const data=require('./'+file)
    if(Array.isArray(data))assert(!data.some(x=>pace.seeds.includes(x.seed)),file)
  }
})
test('room-level competition counts presence once per sample, including unreserved rooms',()=>{
  const players=['Pace','Harbor','Dividend','Lifeline'].map((version,room)=>({room,version}))
  const d={seed:7,rotation:1,rooms:['A','B','C','D','E'],players,roles:[2,3,1,0],
    frames:Array.from({length:401},(_,k)=>({
      tick:k*50||1,holders:[-1,-1,-1,-1,k>200?2:-1],
      creeps:[[0,4,1,2,'rm'],[1,4,2,3,'intercept'],[2,4,3,3,'intercept']],
      flow:[{delivered:k*3}],
      scores:players.map((p,i)=>({rooms:{E:k*(i+1)},remoteHarvest:k*(i+1)}))
    }))}
  const a=require('./pace-fronts.cjs').fronts(d,0)
  assert.equal(a.watch,3)
  assert.deepEqual(a.harvest,[200,200])
  assert.deepEqual(a.income,[600,600])
  assert.deepEqual(a.rooms[0].start,{own:200,reserve:0,rival:0,armed:200,miners:200,both:200})
  assert.equal(a.rooms[0].late.rival,200)
  assert.equal(a.rooms[0].byRival[0].version,'Lifeline')
  d.frames[200].scores[0].remoteHarvest=250
  assert.throws(()=>require('./pace-fronts.cjs').fronts(d,0))
})
test('count lost primary harvest once and include a new replacement room',()=>{
  const {score,group}=require('./pace-history.cjs')
  const room=(name,b,a)=>({room:name,start:{own:b,miners:1,both:0},late:{own:a}})
  const data={rooms:[room('B',1200,2000),room('A',10000,5000),room('C',0,4200)],
    harvest:[11200,11200],income:[10000,9200]}
  const a=score(data)
  assert.equal(a.room,'A')
  assert.equal(a.runnerUp,'B')
  assert.equal(a.strongest,'C')
  assert.equal(a.gain,a.loss)
  assert.equal(group([a]).offset,1)
  assert.equal(group([a]).paid,0)
  data.rooms[1].late.own=5001
  assert.equal(score(data),undefined)
})
test('do not promote a dormant rule or a leader with an unsafe lowest seat',()=>{
  const rows=pace.plan().flatMap(j=>j.versions.map((version,i)=>({seed:j.seed,rotation:j.rotation,
    seat:j.roles[i],version,growth:100+(i===3?25:0),tail:10+i,military:100,survival:-10,
    delivered:4000,upgrades:10,rest:100,pace:i===3?{...paceCounters(),count:1,paid:300,returned:600}:undefined})))
  function paceCounters(){
    const switchI={league:[{}]}
    pace.tracker(0)({all:[],tick:1,mem:[{}],switchI})
    return switchI.league[0].pace
  }
  assert.deepEqual(pace.summarize(rows).byTwenty,['Pace'])
  const chosen=rows.filter(r=>r.version==='Pace'&&r.seed===pace.seeds[0])
  chosen[0].tail=11
  assert.deepEqual(pace.summarize(rows).repeat,[])
  chosen[0].tail=13
  for(const r of chosen.slice(1))r.pace.count=0
  assert.deepEqual(pace.summarize(rows).repeat,[])
})
