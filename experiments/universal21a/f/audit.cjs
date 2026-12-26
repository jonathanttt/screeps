'use strict'
// Validate the published sample and the tick-by-tick counters independently.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
function audit(d){
  const {seed,limit,rooms,terrain,coords,controllers,players,pairs,frames,rotation}=d
  assert(require('./match.cjs').seeds.includes(seed))
  assert.equal(d.engine,'4.4.3')
  assert.deepEqual(players.map(p=>p.room),require('./match.cjs').arena(seed).homes)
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
      if(n)for(const name of ['upgrades','harvest','remoteHarvest','returned','attacks','reserve','hitsTaken','reused','reassigned','partial','retreats','switches'])
        assert(s[name]>=frames[n-1].scores[i][name])
      if(players[i].version==='V21.A')assert(modes.has(s.mode))
      const active=f.creeps.filter(c=>c[0]===i)
      assert.equal(active.length,s.alive)
      assert.equal(active.filter(c=>c[1]!==players[i].room).length,s.outside)
    }
    for(const c of f.creeps){
      assert.equal(c.length,7)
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

function validate(d,variant,seed,i){
 audit(d)
 const {world,players,candidate,sites,remoteHash,pressure,victim,power}=require('./match.cjs').match(seed,i,variant)
 assert.deepEqual([d.variant,d.seed,d.rotation,d.limit,d.map],[variant,seed,i,(pressure||variant==='B')?6000:12000,'open'])
 for(const k of ['rooms','terrain','coords','controllers'])assert.deepEqual(world[k],d[k])
 assert.deepEqual(sites,d.sites)
 for(const [k,p] of d.players.entries()){
   assert.equal(p.hash,players[k].hash)
   assert.deepEqual(p.spawn,players[k].spawn)
   assert.equal(Object.values(p.stats.rooms).reduce((n,x)=>n+x,0),p.stats.remoteHarvest)
   assert(p.stats.reused<=p.stats.reassigned)
   assert(p.stats.collect==null)
   assert.equal(!!p.stats.hitsTaken,!!p.milestones.hit)
 }
 const p=d.players[candidate]
 assert.equal(d.pressure,pressure)
 assert.equal(d.remoteHash,remoteHash)
 assert.deepEqual(d.cost,d.frames.at(-1).cost)
 if(pressure){
   const m=d.patrolData
   assert.equal(m.victim,victim)
   assert.equal(m.power,power)
   assert(m.damage>=0&&m.damage<=m.attacks*power*30)
   assert(m.lostCost>=0&&m.lostCargo>=0)
   assert(m.kills>0||m.lostCost+m.lostCargo===0)
   assert.equal(m.attacks,d.players[victim].stats.hitsTaken)
   assert.equal(m.first,d.players[victim].milestones.hit??null)
   assert(m.first==null||m.first>=4000)
   assert(m.kills<=m.attacks&&m.kills>=0)
 }
 if(variant!=='E'){
   for(const [k,n] of Object.entries(d.decisions))assert(Number.isSafeInteger(n)&&n>=0,k)
   assert(d.frames.some(f=>f.budget&&f.home))
 }
 assert(d.frames.some(f=>f.choice?.options))
 assert.equal((d.events||[]).reduce((s,e)=>s+(e.retreat?.started||0),0),p.stats.retreats)
 assert.deepEqual(d.flow,d.frames.at(-1).flow)
 for(const [n,f] of d.frames.entries()){
   if(!pressure||f.tick<4000)assert(!f.creeps.some(c=>c[4]==='raider'))
   assert.equal(f.cost.length,3)
   for(const [j,c] of f.cost.entries()){
     assert.equal(c.upgrade,f.scores[j].upgrades)
     assert.equal(c.homeCars+c.remoteCars,c.cars)
     assert(c.cars+c.upgraderSpawn<=c.spawn)
     assert(c.usedWork<=c.upgrade&&c.usedWork<=c.rangeWork&&c.rangeWork<=c.workTicks)
     assert(c.emptyWork<=c.workTicks)
     for(const [k,v] of Object.entries(c)){
       assert(Number.isSafeInteger(v)&&v>=0,k)
       if(n)assert(v>=d.frames[n-1].cost[j][k],k)
     }
   }
   assert(!f.choice?.target||d.rooms.includes(f.choice.target))
   assert.equal(f.flow.length,3)
   for(const [j,s] of f.flow.entries()){
     const a=f.scores[j]
     assert.equal(s.harvested,a.remoteHarvest)
     assert.equal(s.transit,f.creeps.filter(c=>c[0]===j&&c[1]!==d.players[j].room).reduce((x,c)=>x+c[5],0))
     assert.equal(s.residual,s.harvested+s.outbound-s.inbound-s.transit)
     assert(s.delivered<=a.returned&&a.returned<=s.inbound&&a.returned>=s.inbound-s.outbound)
     assert(s.cargoTicks<=s.capacityTicks)
     for(const [k,v] of Object.entries(s)){
       assert(Number.isSafeInteger(v))
       if(k!=='residual') assert(v>=0)
       if(n&&!['transit','ground','residual'].includes(k))assert(v>=d.frames[n-1].flow[j][k])
     }
   }
   assert.equal(f.flow.reduce((x,s)=>x+s.taken-s.poached,0),0)
   assert(Array.isArray(f.fleetD))
   for(const line of f.fleetD)for(const k of ['cycle','capacity','goal','trucks','cargo','work','miners'])assert(Number.isFinite(line[k])&&line[k]>=0,k)
 }
}
module.exports={validate}
