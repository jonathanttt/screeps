'use strict'
// Emit a compact audit trail. Never count an unfinished race as a win.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const assert=require('node:assert/strict')
const {prepare}=require('./plan.cjs'),{station}=require('./hub')
const sha=s=>crypto.createHash('sha256').update(s).digest('hex')
function read(seed,variant){
  const file=seed+'-open.json'
  const src=path.join(__dirname,'runs',variant,'results',file)
  const raw=fs.readFileSync(src),r=JSON.parse(raw)
  assert.equal(r.seed,seed)
  assert.equal(r.mode,'open')
  assert.equal(r.engine,'4.3.4')
  assert.equal(r.processor,'4.4.3')
  assert.equal(r.limit,70000)
  assert.equal(r.end,r.frames.at(-1).tick)
  const expected=prepare(seed,'open',variant)
  assert.deepEqual(r.terrain,expected.world.terrain)
  for(const [i,m] of expected.modules.entries()){
    for(const [k,v] of Object.entries(m))assert.equal(r.moduleHashes[i][k],sha(v),variant+' '+k)
    assert.deepEqual(Object.keys(r.moduleHashes[i]).sort(),Object.keys(m).sort())
  }
  const players=r.players.map((p,i)=>{
    const plan=expected.players[i],m=p.milestones
    assert.deepEqual(p.spawn,plan.spawn)
    assert.equal(p.target,plan.target)
    assert.ok(m.rcl5&&m.rcl5<=r.end)
    const snapshot=t=>{
      const {upgrades,returned,trips,spent}=r.frames.find(f=>f.tick===t).scores[i]
      return {upgrades,returned,trips,spent}
    }
    const hubs=['both','hub'].includes(variant)?
      plan.routes.slice(2,4).map(route=>station(route,plan.terrain[0])):[]
    return {name:p.name,rcl3:m.rcl3,rcl4:m.rcl4,rcl5:m.rcl5,
      t10000:snapshot(10000),t25000:snapshot(25000),hubs,
      logistics:r.logistics?.[i]||{flowMoves:0,relays:0,relayEnergy:0}}
  })
  return {seed,variant,end:r.end,sha256:sha(raw),players}
}
const rows=[]
for(const seed of [41019,59366]){
  const base=read(seed,'base')
  rows.push(base)
  for(const key of seed===41019?['hub','flow','both']:['both']){
    const row=read(seed,key)
    for(const [i,p] of row.players.entries()){
      p.saved=base.players[i].rcl5-p.rcl5
      p.fasterPct=+(100*p.saved/base.players[i].rcl5).toFixed(2)
    }
    rows.push(row)
  }
}
console.log(JSON.stringify(rows,null,2))
