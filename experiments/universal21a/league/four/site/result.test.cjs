'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const {rank,series,validate,pack,schedule}=require('../publish.cjs')
const {summarize}=require('../rank.cjs')
const versions=['B','O','Counter+','C']
const order=[0,1,2,3]
const seats=i=>order.map(n=>(n+i)%4)
function fake(seed=123456){
  const rooms=Array.from({length:16},(_,i)=>'W'+(4-i%4)+'N'+(4-Math.floor(i/4)))
  const terrain=rooms.map((_,i)=>String(i%3).repeat(2500))
  const common={seed,versions,normalized:['a','b','c','d'],ticks:1000,
    terrain:createHash('sha256').update(JSON.stringify(terrain)).digest('hex')}
  const jobs=order.map(rotation=>({...common,rotation,roles:seats(rotation),id:['Test',seed,rotation,1000].join('-')}))
  const row={...common,group:'pilot',rows:jobs}
  const games=jobs.map(({roles,rotation,normalized})=>{
    const players=order.map(i=>({room:[0,3,12,15][i],version:versions[roles.indexOf(i)],spawn:[25,25]}))
    const frames=Array.from({length:21},(_,k)=>({
      tick:k*50||1,creeps:order.map(i=>[i,players[i].room,11+k,15,'escort',0]),holders:Array(16).fill(-1),
      structures:[[0,12,13,'road',0]],
      scores:order.map(i=>({harvest:k*400,remoteHarvest:0,rooms:{},upgrades:(50+i+roles.indexOf(i))*k,rcl:1})),
      ledger:order.map(()=>({liquid:0,creepValue:300,spawningValue:0,builtValue:0,attackDeaths:0,storageEnergy:0})),
      cost:order.map(()=>({spawn:200,build:0,repair:0,tower:0})),
      flow:order.map(()=>({delivered:Math.max(0,k-12)*50})),
      account:{sides:order.map(()=>({raidCost:50,escortCost:0}))},
      switchI:{league:order.map(i=>({fight:{self:i,support:0,dual:0,withdraw:0},phase:'E',active:[rooms[6]]}))}
    }))
    return {engine:'4.4.3',seed,variant:'Test',rotation,limit:1000,players,frames,terrain,rooms,
      coords:rooms.map(()=>[[20,20]]),controllers:rooms.map(()=>[30,30]),recorded:1000,complete:true,
      league:{roles,versions,normalized}}
  })
  return {row,games}
}
function example(){
  const {games,row}=fake()
  const other=fake(row.seed+1)
  other.games[1].complete=false
  other.games[1].recorded=500
  other.games[1].frames.length=11
  const complete=pack(row,games),partial=pack(other.row,[other.games[0],other.games[1],null,null])
  const maps=[complete.entry,partial.entry]
  return {'manifest.json':JSON.stringify({maps,series:series(maps)}),[complete.entry.file]:complete.bytes,[partial.entry.file]:partial.bytes}
}
module.exports={example}
if(require.main===module){
  test('Locked draws exclude the smoke seed',()=>{
    for(const m of schedule()){
      assert.notEqual(m.seed,require('../draw.json').smoke)
      assert.equal(m.rows.length,4)
      for(const j of order)assert.deepEqual(m.rows.map(r=>r.roles[j]).sort(),order)
    }
  })
  test('Each matchup uses strategy order rather than physical seat order',()=>{
    const {row,games}=fake()
    for(const j of order)validate(row.rows[j],games[j],true)
    const {entry}=pack(row,games)
    assert.equal(entry.result.winner,'C')
    for(const seat of order){
      const start=entry.result.starts[seat]
      assert.equal(start.room,games[0].rooms[games[0].players[seat].room])
      for(const [k,s] of start.samples.entries()){
        assert.equal(games[s.rotation].league.roles[k],seat)
        assert.equal(s.version,versions[k])
        assert.equal(s.delivered,games[s.rotation].frames.at(-1).flow[seat].delivered)
      }
    }
    assert.equal(entry.result.rows[0].self,1.5)
    assert.equal(entry.result.rows[0].rate,8.2)
    assert.throws(()=>validate(row.rows[0],games[1],true))
    assert.throws(()=>validate(row.rows[0],games[0],false))
    assert.throws(()=>validate({...row.rows[0],terrain:'bad'},games[0],true))
  })
  test('Partial map and missing legs never contribute to the series',()=>{
    const d=JSON.parse(example()['manifest.json'])
    assert(!d.maps[1].result)
    assert.equal(d.maps[1].progress[1].tick,500)
    assert.equal(d.series[0].count,1)
    assert.equal(d.series[0].leader,null)
  })
  test('Equal G does not win. Cross-map ranks and worst gap match rank.cjs',()=>{
    const scorecard=scores=>scores.map((score,i)=>({version:versions[i],tail:0,rate:0,score,delivered:1,
      military:1,losses:0,liquid:0,storage:0,upgrades:0}))
    const cards=[[1,2,2,0],[4,2,1,0],[5,2,1,0],[4,2,1,0]].map(scorecard)
    const maps=cards.map((c,seed)=>({seed,group:'challenge',versions,normalized:['1','2','3','4'],
      ticks:20000,result:rank(order.map(()=>c),versions)}))
    assert.equal(maps[0].result.winner,null)
    const s=series(maps)[0]
    assert.equal(s.leader,'B')
    for(const r of summarize(cards)){
      const actual=s.rows.find(row=>row.version===r.version)
      assert.deepEqual([actual.first,actual.worst,actual.score],[r.wins,r.worst,r.score])
    }
    maps[0].normalized[0]='5'
    assert.equal(series(maps).length,2)
  })
}
