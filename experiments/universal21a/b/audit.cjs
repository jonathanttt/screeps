'use strict'
// Validate the published sample and the tick-by-tick counters independently.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
function audit(d){
  const {seed,limit,rooms,terrain,coords,controllers,players,pairs,frames,rotation}=d
  assert([826738,146581,702912,966945].includes(seed))
  assert.equal(d.engine,'4.4.3')
  assert.deepEqual(players.map(p=>p.room),d.map==='center'?[3,5,1]:[0,8,2])
  assert.equal(new Set(players.map(p=>p.version)).size,3)
  assert.equal(new Set(rooms).size,9)
  assert.equal(terrain.length,9)
  assert(terrain.every(t=>/^[012]{2500}$/.test(t)))
  assert.equal(coords.length,9)
  assert(coords.every(q=>q.length===2))
  assert.equal(controllers.length,9)
  const versions=['V18.C','V21.A','V10']
  const builds=['18c-108723cc1a','21a-4e6bc64fcb','both/open']
  for(const [i,p] of players.entries()){
    assert.equal(p.version,versions[(i+rotation)%3])
    assert.equal(p.build,builds[(i+rotation)%3])
    assert.equal(terrain[p.room][p.spawn[0]+50*p.spawn[1]],'0')
    assert(/^[0-9a-f]{64}$/.test(p.hash))
    assert(p.stats.harvest>0)
    assert.deepEqual(p.stats,frames.at(-1).scores[i])
    for(const tick of Object.values(p.milestones))assert(tick>0&&tick<=limit)
  }
  assert.equal(frames.length,Math.ceil(limit/50)+1)
  assert.equal(frames[0].tick,1)
  assert.equal(frames.at(-1).tick,limit)
  const contact=pairs.map(()=>({ticks:0,near:0}))
  const modes=new Set(['economy','expand','reserve','sprint','emergency','rebuild','recover'])
  for(const [n,f] of frames.entries()){
    if(n)assert.equal(f.tick,Math.min(limit,n*50))
    assert.equal(f.holders.length,9)
    assert(f.holders.every(i=>[-1,0,1,2].includes(i)))
    assert.equal(f.scores.length,3)
    for(const [i,s] of f.scores.entries()){
      if(n)for(const name of ['upgrades','harvest','remoteHarvest','returned','attacks','reserve','watch','retreat','hard','hitsTaken'])
        assert(s[name]>=frames[n-1].scores[i][name])
      if(players[i].version==='V21.A')assert(modes.has(s.mode))
      const active=f.creeps.filter(c=>c[0]===i)
      assert.equal(active.length,s.alive)
      assert.equal(active.filter(c=>c[1]!==players[i].room).length,s.outside)
    }
    for(const c of f.creeps){
      assert.equal(c.length,6)
      assert([0,1,2].includes(c[0])&&rooms[c[1]]&&c[2]>=0&&c[2]<50&&c[3]>=0&&c[3]<50)
      assert.equal(typeof c[4],'string')
      assert(c[5]>=0)
    }
    for(const [k,p] of pairs.entries()){
      const a=f.creeps.filter(o=>o[0]===p.a),b=f.creeps.filter(o=>o[0]===p.b)
      if(a.some(x=>b.some(y=>x[1]===y[1]))){
        assert(p.first&&p.first<=f.tick)
        contact[k].ticks++
      }
      if(a.some(x=>b.some(y=>x[1]===y[1]&&Math.max(Math.abs(x[2]-y[2]),Math.abs(x[3]-y[3]))<=3)))contact[k].near++
    }
  }
  assert.deepEqual(pairs.map(p=>[p.a,p.b]),[[0,1],[1,2],[0,2]])
  for(const [j,p] of pairs.entries()){
    assert(p.roomTicks<=limit&&p.roomTicks>=p.nearTicks&&p.nearTicks>=contact[j].near)
    assert(p.first===null?p.roomTicks===0:p.first>0&&p.first<=limit)
    assert(p.roomTicks>=contact[j].ticks)
    assert(p.mineTicks>=p.sameTicks)
  }
  return true
}

function validate(d, variant, seed, rotation) {
  audit(d)
  const {world,players,pressure}=require('./match.cjs').match(seed,rotation,variant)
  for(const key of ['rooms','terrain','coords','controllers'])assert.deepEqual(d[key],world[key])
  assert.deepEqual([d.variant,d.seed,d.rotation,d.pressure,d.limit],[variant,seed,rotation,pressure,pressure?1500:3000])
  for(const [i,p] of d.players.entries()){
    assert.equal(p.hash,players[i].hash,'Different compiled strategy')
    assert.deepEqual(p.spawn,players[i].spawn)
    if(p.version==='V21.A')assert.equal(p.variant,variant)
    if(!'EH'.includes(variant)||p.version!=='V21.A')assert.equal(p.stats.watch+p.stats.hard+p.stats.retreat,0)
    assert.equal(Boolean(p.stats.remoteHarvest),Boolean(p.milestones.remote))
    assert.equal(Boolean(p.stats.hitsTaken),Boolean(p.milestones.hit))
  }
  if(!pressure)assert(d.players.every(p=>!p.stats.attacks))
  if(pressure)assert(d.frames.some(f=>f.creeps.some(c=>c[4]==='raider')),'No raider spawned')
}
module.exports={validate}
