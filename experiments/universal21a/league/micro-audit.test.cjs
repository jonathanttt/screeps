'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {audit,tail,capacity}=require('./micro-audit.cjs')
const sha=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')
function scene(){
  const players=['O','Counter+','A'].map((version,i)=>({version,room:i,hash:sha({main:i})}))
  const frames=[1,50,100].map(tick=>{
    const row=fn=>players.map((_,i)=>fn(i))
    const money=i=>i===2&&tick>=50?500:0
    return {
      tick,
      switchI:{league:row(i=>({parts:{heal:money(i),move:100}}))},
      cost:row(i=>({spawn:money(i)+100,build:0,tower:0,repair:0})),
      flow:row(()=>({delivered:tick*2})),
      scores:row(()=>({rcl:3,harvest:tick*20,remoteHarvest:tick*3,upgrades:tick*10})),
      ledger:row(()=>({liquid:0,creepValue:0,spawningValue:0,builtValue:0,attackDeaths:tick===100?1:0,damage:50,lostCargo:0,lostCost:0})),
      structures:[[2,5,6,'constructionSite',2],[2,4,6,'extension',0],
        ...Array.from({length:tick>=50?8:0},(_,i)=>[2,i,7,'extension',2])],
      account:{sides:row(()=>({raidCost:200,escortCost:100,raidCount:1,escortCount:1})),
        combat:row(i=>row(j=>({strikes:i*10+j,hpLoss:30,damage:50,deathEvents:1,removed:1})))}
    }
  })
  return {frames,players,roles:[2,0,1],terrain:['plain','plain','swamp'],rooms:['s','t','u'],
    limit:100,recorded:100,complete:true,league:{versions:['A','O','Counter+'],leg:1}}
}
test('a 50-tick account is a cost and time interval, not a per-creep healing count',()=>{
  const d=scene(), r=audit(d).rows[0]
  assert.equal(r.version,'A')
  assert.deepEqual(r.firstHeal,{from:2,to:50})
  assert.equal(r.healParts,2)
  assert.equal(r.healCost,500)
  assert.equal(r.peak,700)
  assert.deepEqual(r.milestones.at(-1),{from:2,to:50,capacity:700})
  assert.equal(r.against[0].inflicted.strikes,20)
  assert.equal(r.against[0].received.strikes,2)
  assert.equal(r.windows[1].netRate,19)
  assert.equal(r.windows[1].attackDeaths,1)
  assert.equal(audit(d).rows[1].firstHeal,null)
})
test('RCL limits, existing structures, room and seat matter for capacity',()=>{
  const f=scene().frames[1]
  f.scores[2].rcl=2
  assert.equal(capacity(f,2,2),550)
  assert.equal(capacity(f,2,0),300)
  f.scores[2].rcl=7
  assert.equal(capacity(f,2,2),1100)
})
test('reject inconsistent costs, readiness or skipped samples',()=>{
  const d=scene()
  d.frames[1].cost[2].spawn++
  assert.throws(()=>audit(d),/body account/)
  d.frames.splice(1,1)
  assert.throws(()=>audit(d))
  const r=scene()
  r.limit=200
  assert.throws(()=>audit(r))
  r.complete=false
  assert.equal(audit(r).complete,false)
})
function checkpoint(d){
  const creep=(hits,log)=>({type:'creep',user:'a2',hits,actionLog:log,body:[{type:'heal',hits:100}]})
  const env={gameTime:70}
  for(const n of d.rooms) env['roomHistory:'+n]={68:'{}',69:'{}'}
  env['roomHistory:u'][68]=JSON.stringify({m:creep(50,{heal:{},healed:{}})})
  env['roomHistory:u'][69]=JSON.stringify({m:creep(58,{heal:{},healed:{},rangedAttack:{}})})
  return {collections:[
    {name:'rooms.terrain',data:d.terrain.map(terrain=>({terrain}))},
    {name:'env',data:[{data:env}]},
    {name:'users.code',data:d.players.map((_,i)=>({user:'a'+i,modules:{main:i}}))}
  ]}
}
test('only the verified history tail reports observed heal actions and positive HP changes',()=>{
  const d=scene(),snapshot=checkpoint(d),s=tail(d,snapshot)
  assert.equal(s.from,68)
  assert.equal(s.through,69)
  assert.deepEqual(s.rows[0],{version:'A',healActions:2,simultaneousShots:1,healedWithPositiveHPDelta:1,
    positiveHPDelta:8,peakLiveHealers:1,woundedNoGunIdleTicks:0,mobilityLostTicks:2})
  snapshot.collections[2].data[0].modules.main=42
  assert.equal(tail(d,snapshot),null)
  const fresh=checkpoint(d)
  fresh.collections[0].data[0].terrain='swamp'
  assert.equal(tail(d,fresh),null)
})
test('a missing history gives no claim about healing',()=>{
  const d=scene(),s=checkpoint(d)
  delete s.collections[1].data[0].data['roomHistory:t']
  assert.equal(tail(d,s),null)
})
test('untracked legacy parts remain unknown and wounded silent healers are counted per tick',()=>{
  const d=scene()
  for(const f of d.frames) delete f.switchI.league[2].parts
  assert.equal(audit(d).rows[0].healParts,null)
  const s=checkpoint(d)
  const h=s.collections[1].data[0].data['roomHistory:u']
  const before=JSON.parse(h[69])
  const c=before.m
  c.hitsMax=400
  c.body.push({type:'ranged_attack',hits:0},{type:'move',hits:0})
  delete c.actionLog.heal
  delete c.actionLog.rangedAttack
  h[69]=JSON.stringify(before)
  assert.equal(tail(d,s).rows[0].woundedNoGunIdleTicks,1)
})
test('compare a shared earlier horizon without using future milestones',()=>{
  const d=scene(),early=audit(d,50)
  assert.equal(early.complete,false)
  assert.equal(early.rows[0].windows.length,1)
  assert.equal(early.rows[1].windows.length,1)
  assert.equal(early.rows[1].windows[0].through,50)
  assert.equal(audit(d).rows[1].windows[1].after,50)
  assert.throws(()=>audit(d,55),/not recorded/)
})
