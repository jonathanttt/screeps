'use strict'
// L reuses I's observer contracts with a different arena, two independent
// campaign ledgers and no scripted waves. Keep earlier audits reproducible.
const assert=require('node:assert/strict')
const hash=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')
const count=n=>Number.isSafeInteger(n)&&n>=0
const add=(a,f)=>a.reduce((s,x)=>s+f(x),0)

// Recreate half-point totals from the economic components, without using
// the publisher's value function, liquid, builtValue, or reported upgrades.
function scores(d){
 const totals=d.players.map((p,i)=>{
   const a=d.ledger[i]
   const cash=a.spawnEnergy+a.extensionEnergy+a.creepEnergy+a.storageEnergy+a.towerEnergy+a.otherEnergy
   const built=a.roadValue+a.extensionValue+a.towerValue+a.storageValue+a.otherBuilt
   const x2=2*(cash+d.cost[i].upgrade)+a.creepValue+a.spawningValue+built
   assert(count(x2))
   return x2
 })
 const [a,b,c]=['V21.A','V10','V18.C'].map(v=>totals[d.players.findIndex(p=>p.version===v)])
 assert([a,b,c].every(count))
 const vsV10=5*a>=6*b,beatsThird=a>c
 return {candidate:a/2,v10:b/2,third:c/2,vsV10,beatsThird,passed:vsV10&&beatsThird}
}

function validateOrders(d,orders,isBlock){
 assert(Array.isArray(orders))
 const seen=new Set()
 let prev=0
 for(const o of orders){
   assert(count(o.tick)&&o.tick>prev&&o.tick<=d.limit)
   assert(o.tick>=240)
   prev=o.tick
   assert(['raid','recon','escort'].includes(o.tag))
   assert(count(o.cost)&&o.cost>0)
   assert(typeof o.name==='string'&&o.name.length&&!seen.has(o.name))
   seen.add(o.name)
   assert(d.rooms.includes(o.target))
   const prices=isBlock&&['O','P'].includes(d.variant)
     ?(o.tag==='escort'?[200,400,600,660,720]:[200,400])
     :(isBlock&&d.variant!=='N'?[200,400]:[200,400,600])
   assert(o.tag==='recon'?o.cost===50:prices.includes(o.cost))
   if(!['N','O','P'].includes(d.variant)||o.tag!=='recon')assert(!d.players.some(p=>d.rooms[p.room]===o.target))
 }
}

// Check actual paid births against each player's own orders, never confuse
// their costs when two players have the same build or order the same tick.
function checkPurchases(f,j,orders){
 const side=f.account.sides[j]
 for(const tag of ['raid','escort','truck']){
   const selected=orders.filter(o=>o.tag===tag)
   assert.equal(side[tag+'Count'],selected.length,'T'+f.tick+' seat '+j+' '+tag+' count')
   assert.equal(side[tag+'Cost'],add(selected,o=>o.cost),'T'+f.tick+' seat '+j+' '+tag+' cost')
 }
 assert(side.truckDelivered<=side.truckReturned)
 assert(add(orders,o=>o.cost)<=f.cost[j].spawn)
}

function audit(d,reverse){
  const {limit,rooms,terrain,coords,controllers,players,pairs,frames,rotation}=d
  assert.equal(players.length,3)
  assert.equal(d.engine,'4.4.3')
  assert.equal(new Set(players.map(p=>p.room)).size,3)
  assert.equal(new Set(players.map(p=>p.version)).size,3)
  assert.equal(rooms.length,9)
  assert.equal(new Set(rooms).size,9)
  assert.equal(terrain.length,9)
  assert(terrain.every(t=>/^[012]{2500}$/.test(t)))
  assert.equal(coords.length,9)
  assert(coords.every(q=>q.length===2))
  assert.equal(controllers.length,9)
  const versions=reverse?['V21.A','V18.C','V10']:['V18.C','V21.A','V10']
  const builds=['21a-4e6bc64fcb','21a-4e6bc64fcb','both/open']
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
      if(players[i].version!=='V10')assert(modes.has(s.mode))
      const active=f.creeps.filter(c=>c[0]===i)
      assert.equal(active.length,s.alive)
      assert.equal(add(active,c=>c[5]),f.ledger[i].creepEnergy)
      assert.equal(add(Object.values(s.rooms),x=>x),s.remoteHarvest)
      assert.equal(active.filter(c=>c[1]!==players[i].room).length,s.outside)
    }
    for(const c of f.creeps){
      assert.equal(c.length,8)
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

function validate(d,seed,i,match=require('./match.cjs').match,variant='L'){
 assert(['L','M','N','O','P'].includes(variant))
 assert(count(i)&&count(seed))
 const rotation=i%3
 assert.deepEqual([d.variant,d.seed,d.rotation,d.limit,d.map],[variant,seed,rotation,20000,'open'])
 audit(d,variant==='M')
 const {world,players,candidate,modules,sites,remoteHash,pressure}=match(seed,rotation,variant)
 const counter=d.players.findIndex(p=>p.version==='V18.C')
 const v10=d.players.findIndex(p=>p.version==='V10')
 assert.equal(candidate,d.players.findIndex(p=>p.version==='V21.A'))
 assert.equal(world.seed,seed)
 for(const k of ['rooms','terrain','coords','controllers'])assert.deepEqual(world[k],d[k])
 assert.deepEqual(sites,d.sites)
 for(const [k,p] of d.players.entries()){
   assert.equal(p.hash,players[k].hash)
   assert.equal(p.hash,hash(modules[k]))
   assert.deepEqual([p.build,p.version,p.room],[players[k].build,players[k].version,players[k].room])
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
 assert.equal(pressure,false)
 assert.equal(d.duel,undefined)
 assert.deepEqual(d.switches.map(e=>[e.tick,e.phase]),[[1,'F'],[6001,'E']])
 assert.deepEqual(d.ledger,d.frames.at(-1).ledger)
 assert.deepEqual(d.account,d.frames.at(-1).account)
 const orders=d.orders
 assert.deepEqual(orders,d.frames.at(-1).switchI.orders)
 validateOrders(d,orders,true)
 validateOrders(d,d.counterOrders,false)
 const tally=d.counter
 const modes=['defend','escort','raid','survey','wait']
 const sampled={}
 for(const k of ['shots','protected','retasks','retreats'])assert(count(tally[k]),k)
 assert(Object.entries(tally.modes).every(([k,n])=>modes.includes(k)&&count(n)))
 assert.equal(add(Object.values(tally.modes),x=>x),d.limit)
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
 if(['N','O','P'].includes(variant))assert(d.frames.some(f=>f.switchI.n?.seen>0))
 else assert(d.frames.some(f=>f.choice?.options))
 assert.equal((d.events||[]).reduce((s,e)=>s+(e.retreat?.started||0),0),p.stats.retreats)
 assert.deepEqual(d.flow,d.frames.at(-1).flow)
 for(const [n,f] of d.frames.entries()){
   const enemy=f.switchI.enemy
   if(enemy){
     assert(modes.includes(enemy.mode))
     sampled[enemy.mode]=(sampled[enemy.mode]||0)+1
     assert(sampled[enemy.mode]<=tally.modes[enemy.mode])
     for(const k of ['shots','protected','retasks','retreats']){
       assert(count(enemy[k]??0))
       sampled[k]=(sampled[k]||0)+(enemy[k]??0)
       assert(sampled[k]<=tally[k])
     }
   }
   assert.equal(f.switchH.phase,d.switches.findLast(a=>a.tick<=f.tick).phase)
   for(const [j,l] of f.ledger.entries()){
     assert(Object.values(l).every(k=>Number.isSafeInteger(k)&&k>=0))
     assert.equal(l.spawnEnergy+l.extensionEnergy,f.scores[j].bank)
     assert.equal(l.liquid,l.spawnEnergy+l.extensionEnergy+l.creepEnergy+l.storageEnergy+l.towerEnergy+l.otherEnergy)
     assert.equal(l.builtValue,l.roadValue+l.extensionValue+l.towerValue+l.storageValue+l.otherBuilt)
   }

   assert.deepEqual(f.switchI.orders,orders.filter(o=>o.tick<=f.tick))
   assert.equal(f.account.sides.length,3)
   assert.equal(f.account.combat.length,3)
   checkPurchases(f,candidate,f.switchI.orders)
   checkPurchases(f,counter,d.counterOrders.filter(o=>o.tick<=f.tick))
   checkPurchases(f,v10,[])
   assert.equal(f.ledger.length,3)
   for(const [j,row] of f.account.combat.entries()){
     assert.equal(row.length,3)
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
 return scores(d)
}
module.exports={validate,scores}
