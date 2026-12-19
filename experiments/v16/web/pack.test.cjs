'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {sha}=require('../../v13/pack.cjs')
const plan=require('../plan.cjs')
const {validate}=require('../pack.cjs')
const {rates,summarize,report}=require('./metrics.cjs')
const seed=906579,v='a'
function fixture(tick5=30000){
  const g=plan.prepare(seed,'open',v)
  const r={seed,variant:v,mode:'open',engine:'4.3.4',processor:'4.4.3',limit:30000,end:tick5||30000,
    frames:[],samples:[],moduleHashes:g.modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,s])=>[k,sha(s)])))}
  for(const k of ['terrain','coords','rooms','controllers','exits'])r[k]=g.world[k]
  r.players=g.players.map((p,i)=>({room:i?8:0,spawn:p.spawn,target:p.target,options:p.options,
    milestones:{rcl2:500,rcl3:3700,rcl4:12347,...(tick5&&{rcl5:tick5})}}))
  const times=new Set([1,12347,r.end])
  for(let t=50;t<=r.end;t+=50)times.add(t)
  for(const t of Array.from(times).sort((a,b)=>a-b)){
    const rcl=tick5&&t===tick5?5:t>=12347?4:t>=3700?3:t>=500?2:1
    const progress=rcl===4?(t-12347)*20:0,upgrades=progress+[0,0,200,45200,180200,585200][rcl]
    const scores=r.players.map(()=>({rcl,progress,tick:t,stored:0,bank:300,warehouse:0,carried:0,
      work:20,alive:0,away:0,awayCars:0,upgrades,harvested:upgrades,
      spent:0,build:0,repair:0,returned:0,remoteHarvest:0,mine0:0,mine1:0,reserveTicks:0}))
    const rooms=r.rooms.map((_,j)=>({sources:r.coords[j].map(()=>1500),piles:[],dots:[],structures:[]}))
    r.frames.push({tick:t,rooms,scores})
    if(t%500===0||t===50||t===r.end)r.samples.push({tick:t})
    if(t===r.end)r.players.forEach((p,i)=>{p.stats=scores[i]})
  }
  return r
}
test('strict deadline, inclusive deadline, censored scores and dual early finish',()=>{
  for(const [finish,strict,by] of [[29999,1,1],[30000,0,1],[null,0,0]]){
    const r=fixture(finish)
    validate(r,seed,v)
    const s=summarize(r,0)
    assert.deepEqual([s.rcl5,s.under30000,s.by30000],[finish,strict,by])
    assert.equal(s.missing,finish?0:405000-(30000-12347)*20)
    assert.equal(s.duration45,finish?finish-12347:null)
    assert.equal(s.first10k.upgrade,20)
    assert.equal(s.first10k.samples,200)
  }
})
test('measure only through the first RCL5 of the selected side',()=>{
  const r=fixture()
  const t=16000
  r.players[0].milestones.rcl5=t
  for(const f of r.frames)if(f.tick>=t)Object.assign(f.scores[0],{rcl:5,progress:0,upgrades:585200})
  const s=summarize(r,0)
  assert.equal(s.from4.ticks,t-12347)
  assert.equal(s.first10k,null)
  const rows=report({[seed]:{[v]:{summary:[s,summarize(r,1)]}}},[seed],[v]).trimEnd().split('\n')
  assert.equal(rows.length,3)
  assert(rows.every(l=>l.split(',').length===rows[0].split(',').length))
})
test('measure dry workers in range only, skip extra event frames for pile means',()=>{
  const r=fixture()
  const room=t=>r.frames.find(f=>f.tick===t).rooms[0]
  const [x,y]=r.controllers[0],mine=r.coords[0][0]
  room(12347).piles.push([...mine,900])
  room(12350).piles.push([...mine,200])
  room(12350).dots.push([3,x,y,2,0],[3,x,y,0,0],[3,x,y,0,1])
  const frame=r.frames.find(f=>f.tick===12400)
  frame.rooms[r.players[0].target].piles.push([3,2,100],[4,2,300])
  frame.scores[0].remoteHarvest=530
  const m=rates(r,0,12347,12400)
  assert.equal(m.outsideGround,200)
  assert.equal(m.remote,10)
  assert.equal(summarize(r,0).from3.ticks,12347-3700)
  assert.equal(m.samples,2);assert.equal(m.emptyPct,50);assert.equal(m.mineGround,100)
  assert.equal(rates(r,0,12400,12450).emptyPct,null)
  delete r.players[0].milestones.rcl4
  delete r.players[0].milestones.rcl5
  assert.equal(summarize(r,0).from4,null)
})
test('reject missing sample, forged module hash and changed cargo',()=>{
  const r=fixture()
  r.moduleHashes[0].main='changed'
  assert.throws(()=>validate(r,seed,v),/Strategy/)
  const r2=fixture()
  r2.frames.splice(2,1)
  assert.throws(()=>validate(r2,seed,v),/Missing snapshot/)
  const r3=fixture()
  r3.frames[0].scores[0].carried=5
  assert.throws(()=>validate(r3,seed,v))
})
