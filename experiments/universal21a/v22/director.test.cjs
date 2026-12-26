'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {decide, approve, run} = require('./director.js')
const fixture = {
  level: 4, demand:20, net:12, load:55, active:1, sites:2, risk:0, stock:400, replace:0,
  gap:32000, total:405000, age:20000, safety:null, floor:false, externalNet:3,
  baseWork:20, baseBuffer:0
}
const policy = changes => decide({...fixture,...changes})

test('opportunity, income and spare production slots all matter to an expansion', () => {
  const d = policy()
  assert.equal(d.mode, 'expand')
  assert.deepEqual(d.axes,{economy:60,capacity:45,territory:65,tech:92,military:0,resilience:100})
  assert(d.grow && d.invest)
  assert.equal(policy({sites:0}).mode,'economy')
  assert.equal(policy({sites:0}).grow,false)
  assert.equal(policy({floor:true}).grow,false)
  assert.equal(policy({externalNet:-5}).invest,false)
  assert.equal(policy({net:-3}).reason,'deficit')
  assert.equal(policy({load:85}).reason,'busy')
  assert.equal(policy({load:85}).grow,false)
  assert.equal(policy({load:72}).invest,false)
})
test('near unlock prioritizes technology while a threatened route prioritizes defense', () => {
  const d = policy({gap:2000})
  assert.equal(d.mode,'sprint')
  assert(d.work > policy().work)
  assert(!d.grow && !d.invest)
  const threatened = policy({risk:2})
  assert.equal(threatened.mode,'defend')
  assert(threatened.army > policy().army)
  assert(threatened.buffer > policy().buffer)
  assert(!threatened.invest)
})
test('preserve a restart, prioritize earlier RCL and inhibit discretionary operations', () => {
  assert.equal(policy({age:350}).mode,'bootstrap')
  for (const safety of ['emergency','rebuild','recover']) {
    const d = policy({safety,baseWork:5,baseBuffer:5000})
    assert.equal(d.mode,safety)
    assert.equal(d.army,0)
    assert(!d.grow && !d.invest && !d.vault)
    assert.equal(d.work,5)
    assert.equal(d.buffer,5000)
  }
})
test('low replacement coverage limits speculative bids and a mature surplus permits a vault', () => {
  assert.equal(policy({stock:10,replace:700,net:6}).mode,'conserve')
  assert.equal(policy({stock:10,replace:700,net:12}).invest,false)
  assert.equal(policy({level:4}).vault,false)
  assert.equal(policy({level:5}).vault,true)
  assert.equal(policy({level:5,net:2}).vault,false)
})
test('tight budget allows the first car and succession on an existing line', () => {
  const bids = [{reason:'open'},{reason:'package',bundle:true},{reason:'scale',d:{capacity:200},gain:120,charge:400},
    {reason:'scale',d:{capacity:0}},{reason:'replace'},{reason:'collect'}]
  assert.deepEqual(approve(bids,policy()),bids)
  assert.deepEqual(approve(bids,policy({net:-2})),bids.slice(3))
  assert.deepEqual(approve(bids,policy({load:72})),[bids[0], ...bids.slice(3)])
})
test('observations charge a busy spawn once per birth, cap history and reset on gaps', () => {
  const sp={room:{controller:{level:4,progressTotal:405000},name:'test',storage:{my:true}}}
  const input={mode:'economy',metrics:{home:20,inbound:4,remoteNet:3,stock:750,replace:300,gap:40000}}
  const prev={remote:{n:{active:['external'],sites:[{state:'seen',net:120,seen:0}]}}}
  const step=() => run(sp,{coords:[[1,2]]}, input, prev)
  try {
    global.Game={time:1,creeps:{a:{body:[{type:'move'},{type:'move'}]}}}
    global.Memory={v21i:{j:{floor:false}}}
    global.BODYPART_COST={move:50}
    step()
    sp.spawning={name:'a'}
    for(let t=2;t<=11;t++){Game.time=t;step()}
    assert.equal(Memory.v22History.paid,100)
    assert.equal(Memory.v22.net,14)
    assert.equal(Memory.v22.load,100)
    delete sp.spawning
    for(let t=12;t<=1501;t++){Game.time=t;step()}
    assert.equal(Memory.v22History.rows.length,4)
    assert.equal(Memory.v22.load,0)
    assert.equal(Memory.v22.net,24)
    assert.equal(input.buffer,Memory.v22.buffer)
    assert.equal(input.workCap,Memory.v22.work)
    Game.time=1599
    step()
    assert.equal(Memory.v22History.paid,0)
    assert.equal(Memory.v22.since,1599)
  } finally {
    delete global.Game
    delete global.Memory
    delete global.BODYPART_COST
  }
})
test('candidate compiles, patches both production phases and leaves P unchanged', () => {
  const {match,hash}=require('../p/match.cjs')
  const r=match(69525677,0),p=r.modules[r.candidate]
  const digest=hash(p)
  const m=require('./bot.cjs').apply(p)
  assert.equal(hash(p),digest)
  assert.notEqual(hash(m),digest)
  for(const field of ['hf_main','he_main','infra','he_infra','u16scale','he_u16scale','u18remote','he_u18remote','block']) {
    assert.notEqual(m[field],p[field])
    new Function(m[field])
  }
  new Function(m.v22Director)
})
test('RCL5 may reach the vault prerequisite when the director authorizes it', () => {
  const r=require('../p/match.cjs').match(69525677,0)
  const m=require('./bot.cjs').apply(r.modules[r.candidate])
  for(const k of ['infra','he_infra']){
    const expr=m[k].match(/const capacity = (.+)/)[1]
    const capacity=new Function('level','Memory','return '+expr)
    for (const [level,vault,n] of [[4,true,7],[5,false,7],[5,true,8],[6,false,8]])
      assert.equal(capacity(level,{v22:{vault}}),n)
    assert.match(m[k],/buildVault = stable && Memory.v22.vault && extensions.length >= 8/)
  }
})
