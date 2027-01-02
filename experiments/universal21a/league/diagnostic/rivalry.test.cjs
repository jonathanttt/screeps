'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {forecast,leader}=require('./rivalry.cjs')
const {plan}=require('./recon-policy.js')
const {patch}=require('./convert-build.cjs')
test('no player role, invisible cargo, hidden progress or future frame reaches a forecast',()=>{
  const frame={tick:100,creeps:[[0,5],[0,2],[1,5,0,0,'worker',40],[2,6,0,0,'far',100]],
    scores:[{},null,{rcl:2,progress:1},null],holders:{5:3,6:2}}
  const d={players:[0,1,2,3].map(room=>({room})),frames:[frame]}
  const before=forecast(d,0,100)
  assert.equal(before.choices.known,2)
  assert.equal(before.choices.cargo,1)
  assert.equal(before.choices.reserved,3)
  assert.equal(before.choices.complete,null)
  frame.creeps[2][4]='other'
  frame.creeps[3][5]=900
  frame.scores[3]={rcl:8,progress:100}
  d.frames.push({tick:101})
  assert.deepEqual(forecast(d,0,100),before)
  assert.equal(leader([{index:1,a:9},{index:2,a:9}],'a'),null)
  assert.equal(leader([],'a'),null)
})
test('passive arm only reads visible rival controllers, active arm releases the scout after one visit',()=>{
  global.Memory={}
  global.Game={map:{getRoomLinearDistance:()=>1},rooms:{H:{name:'H',controller:{my:true,owner:{}}}}}
  const scouts=['x','y'].map(name=>({name,room:{name:'H'},ticksToLive:500}))
  const book={A:{closed:true,seen:2},B:{closed:true,seen:1},C:{closed:false,seen:0}}
  assert.equal(plan(scouts,book,500,false),undefined)
  assert.deepEqual(Memory.rivalIntel.rooms,{})
  assert.equal(plan(scouts.slice(1),book,500,true),undefined)
  const job=plan(scouts,book,500,true)
  assert.equal(job.dest,'B')
  assert.equal(plan(scouts,book,501,true),job)
  Game.rooms.B={name:'B',controller:{owner:{username:'user'},level:4,progress:60}}
  assert.equal(plan(scouts,book,555,true),undefined)
  assert.equal(Memory.rivalIntel.seen,1)
  assert.equal(Memory.rivalIntel.rooms.B.progress,60)
  delete Game.rooms.B
  assert.equal(plan(scouts,book,700,true).dest,'A')
  assert.equal(plan([],book,701,true),undefined)
  assert.equal(Memory.rivalIntel.lost,1)
  assert.equal(plan(scouts,book,1020,true),undefined)
  assert.equal(plan(scouts,book,1300,true).dest,'A')
  plan(scouts,book,1501,true)
  assert.equal(Memory.rivalIntel.expired,1)
})
test('no other module changes or new spawn orders in the scouting patch',()=>{
  const {r,job}=require('./pursuit.cjs').build(7,'Long')
  const base=r.modules[job.seat],a=patch(base,'Observe'),b=patch(base,'Recon')
  assert.deepEqual({...a,block:a.block.replace('scouts,book,now,false','scouts,book,now,true')},b)
  assert.match(b.block,/peek\?\.unit===c\.name&&peek\.dest===name&&r===name/)
  assert.equal(b.block.split(' const detached=')[1],base.block.split(' const detached=')[1])
})
test('historical forecast reproduces the stated denominator and distinguishes both winners',()=>{
  const {summary,games}=require('./rivalry-results.json')
  assert.deepEqual(require('./rivalry.cjs').summarize(games),summary)
  assert.equal(summary.count,16)
  assert(games.every(g=>g.seat!==g.best))
  assert.equal(summary.screens[1].oracleController,11)
  assert.equal(summary.screens[1].signals.cargo.correct,6)
})
