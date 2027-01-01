'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {verdict,price,record,confirm}=require('./anchor-policy.js')
const {review}=require('./anchor-review.cjs')
const {roster,tracker,plan,summarize}=require('./anchor.cjs')
test('restore a confirmed route using same-source credit rather than room-wide credit',()=>{
  const row={age:10,now:700,last:510,gain:800,capacity:150,cycle:100}
  assert.equal(verdict(row),'restore')
  for(const v of [{last:499},{capacity:100},{last:null},{unsafe:true},{foreign:true},{brake:true},{gain:0}]){
    assert.equal(verdict({...row,...v}),'pause')
  }
  assert.equal(verdict({...row,last:null,age:160}),'normal')
  assert.equal(verdict({...row,age:301}),'normal')
})
test('a stopped line cannot spend on replacement while a productive sister source keeps its bid',()=>{
  const s={loss:{},pause:0,restore:0,rescues:0}
  const c={memory:{line:'L',target:'M'}}
  record(s,c,100)
  record(s,c,160)
  assert.equal(s.loss.L.at,100)
  const l={source:{id:'L'},d:{work:0,capacity:500,cycle:70}}
  const a={M:{all:[l],reach:true,info:{last:160,back:7000}}}
  const state={harbor:{Q:{last:160}}}
  const rows=[{line:'Q',role:'rc'},{line:'L',role:'rm',gain:600,rank:800}]
  price(s,a,rows,state,160)
  assert.deepEqual(rows,[{line:'Q',role:'rc'}])
  assert.equal(l.avoid,true)
  assert.equal(s.pause,1)
  price(s,a,rows,state,161)
  assert.equal(s.pause,1)
  // Each tick the live strategy constructs a fresh fleet and fresh bids.
  l.avoid=false
  state.harbor.L={last:162}
  rows.push({line:'L',role:'rm',gain:600,rank:800})
  price(s,a,rows,state,162)
  assert.equal(rows[1].rank,1250)
  assert.equal(rows[1].restore,true)
  assert.equal(s.restore,1)
  confirm(s,{...rows[1],at:163,room:'M'})
  assert.equal(s.rescues,1)
  assert(!s.loss.L)
})
test('contested claim needs a visible worker and excludes renewals or existing claims',()=>{
  const text=roster().Anchor.m.anchor
  const m={},calls=[]
  const Memory={control:{held:{}}}
  const fn=new Function('module','require','FIND_HOSTILE_CREEPS','WORK','Memory',text)
  fn(m,()=>({book:v=>calls.push(v)}),1,2,Memory)
  const ctx={name:'test',now:450,info:{},bids:[],room:{find:()=>[]},all:[{d:{contested:true,miners:1},source:{x:1,y:2}}]}
  const check=()=>m.exports.dispute(ctx)
  check()
  ctx.room.find=()=>[{getActiveBodyparts:()=>2,pos:{inRangeTo:()=>true}}]
  Memory.control.held.test=400
  check()
  ctx.now=600
  ctx.bids=[{room:'test',role:'rv'}]
  check()
  assert.equal(calls.length,0)
  ctx.bids=[]
  check()
  assert.equal(calls.length,1)
})
test('sampling counts each birth once and retains independent disabled-line time per player',()=>{
  const watch=tracker(),s={league:[{},{},{},{}]},all=[{type:'creep',_id:'a',name:'one',spawning:true}]
  for(let tick=1;tick<=50;tick++){
    watch({tick,all,switchI:s,owner:()=>0,mem:[{creeps:{one:{role:'rv'}},v13eStatus:{remote:{tick,fleetD:[{miners:1,work:0}]}}},{},{},{}]})
  }
  assert.equal(s.league[0].anchor.starts,1)
  assert.equal(s.league[0].anchor.blocked,50)
  assert.equal(s.league[1].anchor.blocked,0)
})
test('do not attribute two events in one frame to the same room',()=>{
  const frames=Array.from({length:401},(_,j)=>{
    const v=Number(j>=20)
    return {tick:j*50||1,flow:[{delivered:j*100}],scores:[{rooms:{R:10*j}},{rooms:{R:j*4}}],
      holders:[0],switchI:{league:[{anchor:{pause:v,restore:0,rescues:0,paid:0,divert:0,relieved:v,
        last:v?{at:988,action:'pause',room:'R'}:null}}]}}
  })
  const rows=review({frames,rooms:['R'],players:[{},{}]},0)
  assert.equal(rows.length,2)
  assert.equal(rows[1].room,null)
  assert.deepEqual(rows[1].before,{income:1000})
  assert.deepEqual(rows[0].after,{income:1000,own:100,theirs:40,held:10})
})
test('a challenger cannot pass without activation and the worst-seat, survival and lead checks',()=>{
  const jobs=plan()
  assert.deepEqual(jobs,require('./anchor-lock.json'))
  const rows=jobs.flatMap(j=>j.versions.map((version,i)=>({version,seed:j.seed,rotation:j.rotation,
    seat:j.roles[i],growth:i===3?125:100,tail:i+10,military:50,survival:-100,delivered:700,rest:0,upgrades:90,
    anchor:{relieved:1,paid:1}})))
  assert.deepEqual(summarize(rows).byTwenty,['Anchor'])
  const group=rows.filter(r=>r.version==='Anchor')
  group.slice(0,4).forEach(r=>r.anchor.paid=0)
  assert.deepEqual(summarize(rows).repeat,[])
  group[0].anchor.paid=1
  rows[1].survival=-90
  assert.deepEqual(summarize(rows).repeat,[])
  rows[1].survival=-100
  group[0].growth=98
  assert.deepEqual(summarize(rows).repeat,[])
})
