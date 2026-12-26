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
      assert.equal(c.length,['I0','I1'].includes(d.variant)?7:8)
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

function validate(d,variant,seed,i,match=require('./match.cjs').match){
 audit(d)
 const {world,players,candidate,sites,remoteHash,pressure}=match(seed,i,variant)
 assert.deepEqual([d.variant,d.seed,d.rotation,d.limit,d.map],[variant,seed,i,20000,'open'])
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
 const scenario=variant.match(/^(K|Kplus|Press|Block|Lean|Scout)_(none|standard|strong)$/)
 assert.equal(pressure,scenario?.[2]!=='none')
 if(!pressure){
   assert.equal(d.duel,undefined)
   assert.equal(d.account.sides[d.players.findIndex(p=>p.version==='V18.C')].raidCount,0)
 }
 if(pressure){
   const x=d.players.findIndex(p=>p.version==='V18.C')
   const seen=new Set()
   for(const o of d.duel.orders){
     assert([0,1].includes(o.dest))
     assert.equal(o.wave,Math.floor((o.tick-4000)/(scenario?.[2]==='strong'?800:1600)))
     assert(o.tick>=4000&&o.tick<=d.limit)
     const k=o.wave+'-'+o.dest
     assert(!seen.has(k))
     seen.add(k)
   }
   assert(d.cost[x].spawn>=390*seen.size)
   assert(d.duel.orders.length>0)
   // Third-party requests can be superseded by that player's other intents.
   // The submitted queue is an upper bound, only real births are costs.
   const rivals=d.account.sides[x]
   assert(rivals.raidCount>0&&rivals.raidCount<=d.duel.orders.length)
   assert.equal(rivals.raidCost,390*rivals.raidCount)
 }
 assert.deepEqual(d.switches.map(e=>[e.tick,e.phase]),[[1,'F'],[6001,'E']])
 assert.deepEqual(d.ledger,d.frames.at(-1).ledger)
 assert.deepEqual(d.account,d.frames.at(-1).account)
 assert.deepEqual(d.orders,d.frames.at(-1).switchI.orders)
 const mine=d.account.sides[candidate]
 const orders=d.orders
 const tags=scenario?['raid','recon','escort']:{I0:[],I1:[],I2:['raid'],I3:['raid','recon'],I4:['raid','recon','escort'],J:['raid','recon','escort'],K:['raid','recon','escort'],P:['raid'],C:['truck']}[variant]
 assert(orders.every((o,n)=>tags.includes(o.tag)&&o.cost>0&&o.tick>=(['Press','Block','Scout'].includes(scenario?.[1])?240:o.tag==='recon'?1600:3200)&&(!n||o.tick>orders[n-1].tick)))
 for(const tag of ['raid','escort','truck']){
   const selected=orders.filter(o=>o.tag===tag)
   assert.equal(mine[tag+'Count'],selected.length)
   assert.equal(mine[tag+'Cost'],selected.reduce((total,x)=>total+x.cost,0))
 }
 if(variant==='C'||variant==='P'){
   assert.equal(orders.length,1)
   assert.equal(orders[0].cost,variant==='P'?390:400)
 }
 assert(mine.truckDelivered<=mine.truckReturned)
 assert(orders.reduce((s,x)=>s+x.cost,0)<=d.cost[candidate].spawn)
 // Actual lost HP on simultaneous attacks is attributed to the largest contributor.
 // Nominal attack damage is per attacker. Compare on the victim column only.
 for(const j of [0,1,2]){
   const total=key=>d.account.combat.reduce((n,row)=>n+row[j][key],0)
   assert(total('hpLoss')<=total('damage'))
 }
 for(const [k,row] of d.account.combat.entries()){
   for(const [j,c] of row.entries()){
     assert(c.strikes>=c.removed&&c.removed>=c.lethal)
     assert(c.removed>=c.deathEvents&&c.counters<=c.strikes)
     if(j===k)assert.equal(c.strikes,0)
   }
 }
 {
   for(const [k,n] of Object.entries(d.decisions))assert(Number.isSafeInteger(n)&&n>=0,k)
   assert(d.frames.some(f=>f.budget&&f.home))
 }
 assert(d.frames.some(f=>f.choice?.options))
 assert.equal((d.events||[]).reduce((s,e)=>s+(e.retreat?.started||0),0),p.stats.retreats)
 assert.deepEqual(d.flow,d.frames.at(-1).flow)
 for(const [n,f] of d.frames.entries()){
   assert.equal(f.switchH.phase,d.switches.findLast(a=>a.tick<=f.tick).phase)
   for(const [j,l] of f.ledger.entries()){
     assert(Object.values(l).every(k=>Number.isSafeInteger(k)&&k>=0))
     assert.equal(l.spawnEnergy+l.extensionEnergy,f.scores[j].bank)
     assert.equal(l.liquid,l.spawnEnergy+l.extensionEnergy+l.creepEnergy+l.storageEnergy+l.towerEnergy+l.otherEnergy)
     assert.equal(l.builtValue,l.roadValue+l.extensionValue+l.towerValue+l.storageValue+l.otherBuilt)
   }
   if(f.tick<3200)assert(!f.creeps.some(c=>c[4]==='raider'))
   assert.deepEqual(f.switchI.orders,orders.filter(o=>o.tick<=f.tick))
   assert.equal(f.account.sides.length,3)
   for(const [j,row] of f.account.combat.entries()){
     for(const [k,cell] of row.entries()){
       for(const name of ['strikes','damage','removed','lethal','lostCargo','lostCost','hpLoss']){
         assert(Number.isSafeInteger(cell[name])&&cell[name]>=0)
         if(n)assert(cell[name]>=d.frames[n-1].account.combat[j][k][name])
       }
     }
   }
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
