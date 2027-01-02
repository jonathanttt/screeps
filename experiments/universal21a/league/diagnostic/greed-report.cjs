'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {sample}=require('./reach-report.cjs')
const {read}=require('../engine/score.cjs')
const {validate}=require('../four/publish.cjs')
const {file}=require('./pursuit.cjs')
const locks=['Long','Greed'].map(k=>require('./pursuit-'+k+'-lock.json'))
const checkpoints=[4000,10000,15000,20000]
// Sum positions over 50-tick samples. A fighter away from a miner might
// be raiding or scouting. Same room does not prove successful protection.
function presence(d,i,t){
  const home=d.players[i].room
  const x={samples:0,minerRooms:0,contested:0,unguarded:0,withFighter:0,
    home:0,otherBase:0,withMiner:0,away:0,attackDeaths:d.frames[t/50].ledger[i].attackDeaths}
  for(const f of d.frames.slice(1,t/50+1)){
    x.samples++
    const own=f.creeps.filter(c=>c[0]===i)
    const mil=own.filter(c=>c[4]==='intercept')
    const active=new Set(own.filter(c=>c[4]==='rm'&&c[1]!==home).map(c=>c[1]))
    x.minerRooms+=active.size
    for(const room of active){
      const guard=mil.some(c=>c[1]===room)
      if(guard)x.withFighter++
      if(f.creeps.some(c=>c[0]!==i&&c[1]===room&&c[4]==='intercept')){
        x.contested++
        if(!guard)x.unguarded++
      }
    }
    for(const c of mil){
      if(c[1]===home)x.home++
      else if(d.players.some(p=>p.room===c[1]))x.otherBase++
      else if(active.has(c[1]))x.withMiner++
      else x.away++
    }
  }
  return x
}
function side(d,i,t){
  const row=sample(d,i,t),f=d.frames[t/50],s=f.scores[i]
  const tail=t>5000?(row.net-sample(d,i,t-5000).net)/5000:null
  const rooms=Object.values(s.rooms)
  assert.equal(rooms.reduce((n,x)=>n+x,0),row.mined)
  return {...row,tail,presence:presence(d,i,t),player:d.players[i].version,roomCount:rooms.filter(x=>x>=10000).length,
    topRoom:Math.max(0,...rooms),reserve:s.reserve,rcl:s.rcl,unspent:f.ledger[i].liquid,
    offloadGap:row.net-(f.cost[i].upgrade??row.upgrades),empty:f.cost[i].emptyWork,work:f.cost[i].workTicks}
}
function game(j){
  const d=validate(j,read(file(j.id)),true)
  assert.equal(d.recorded,20000)
  const snapshots=checkpoints.map(t=>{
    const [a,b,c,i]=j.roles
    assert.equal(i,j.seat)
    const self=side(d,i,t)
    const rivals=[a,b,c].map(k=>side(d,k,t)).sort((x,y)=>y.score-x.score)
    const first=rivals[0]
    const pct=100*(self.score/first.score-1)
    return {self,rivals,pct,win:self.score>first.score,clear:self.score>=first.score*1.2}
  })
  const lanes={},growth={},orders=d.pursuit.orders
  for(const o of orders){
    if(o.growth){
      const x=growth[o.growth]||={first:o.tick,count:0,paid:0}
      x.count++
      x.paid+=o.cost
    }
    if(!['rm','rc','rv'].includes(o.role))continue
    const a=lanes[o.target]||={rm:0,rc:0,rv:0,first:o.tick}
    a[o.role]+=o.cost
  }
  const f=d.frames.at(-1)
  for(const [room,n] of Object.entries(f.scores[j.seat].rooms)){
    const a=lanes[room]||={rm:0,rc:0,rv:0}
    a.mined=n
  }
  assert.equal(orders.reduce((s,o)=>s+o.cost,0),f.cost[j.seat].spawn)
  const game={id:j.id,seed:j.seed,index:j.index,home:j.home,snapshots,lanes,growth}
  if(j.variant==='Clear'){
    const landing=f.switchI.league[j.seat].landing
    assert.equal(landing.bounces,d.edge.observed)
    assert(landing.bounces<=landing.entries)
    game.edge={...d.edge,entries:landing.entries}
  }
  return game
}
function paired(a,b){
  for(const k of ['seed','terrain','rotation','home','roles','ticks','seat','index'])assert.deepEqual(a[k],b[k])
  for(const i of a.roles.slice(0,3))assert.equal(a.hashes[i],b.hashes[i])
  assert.notEqual(a.hashes[a.seat],b.hashes[b.seat])
}
function report(partial=false){
  const rows=[]
  const totals={paired:0,faster:0,previousWins:0,wins:0,clear:0,income:0,growth:0}
  assert.equal(locks[0].length,8)
  assert.equal(locks[1].length,8)
  for(const [k,a] of locks[0].entries()){
    const b=locks[1][k]
    paired(a,b)
    const trials=[a,b].map(j=>partial&&!fs.existsSync(file(j.id))?null:game(j))
    const row={index:a.index,home:a.home,seed:a.seed,base:trials[0],greed:trials[1]}
    rows.push(row)
    if(!trials.every(Boolean))continue
    const [u,v]=trials.map(x=>x.snapshots.at(-1))
    totals.paired++
    totals.previousWins+=Number(u.win)
    totals.wins+=Number(v.win)
    totals.clear+=Number(v.clear)
    const delta=row.delta={}
    for(const key of ['score','net','upgrades','delivered','spawn','military','tail','lost','reserve'])
      delta[key]=v.self[key]-u.self[key]
    totals.faster+=Number(delta.upgrades>0)
    totals.income+=Number(delta.net>0)
    totals.growth+=Number(delta.score>0)
  }
  if(!partial)assert.equal(totals.paired,8)
  return {totals,rows}
}
if(require.main===module){
  const partial=process.argv.includes('--partial')
  const r=report(partial)
  for(const row of r.rows)for(const g of [row.base,row.greed]){
    if(!g)continue
    const {self:s,rivals:[v],pct}=g.snapshots.at(-1)
    console.log(g.index,s.player,v.player,pct.toFixed(1)+'%',s.delivered,s.net,s.upgrades,s.reserve,JSON.stringify(g.growth))
  }
  console.log(r.totals)
  if(!partial)fs.writeFileSync(path.join(__dirname,'greed-results.json'),JSON.stringify(r)+'\n')
}
module.exports={report,game,paired,presence,side}
