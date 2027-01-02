'use strict'
const assert=require('node:assert/strict')
const {validate}=require('../four/publish.cjs')
const {read}=require('../engine/score.cjs')
const {file}=require('./pursuit.cjs')
const reach=require('./reach-report.cjs'),original=require('./anchor-lock.json')
const history=require('./reach-results.json')
const arms=['Anchor','Press','Relay','Cut','Advance','Repeat']
const avg=(rows,get)=>rows.reduce((n,x)=>n+get(x),0)/rows.length
const end=r=>r.stages.at(-1)
const worst=history.matches.filter(m=>!m.rows.some(r=>r.won)).map(m=>m.index)
function inspect(index,variant){
  const ref=original[index],base=reach.readArm(index,'Anchor')
  if(variant==='Anchor')return base.summary
  const j=require('./pursuit-'+variant+'-lock.json').find(j=>j.index===index)
  const d=validate(j,read(file(j.id)),true),p=d.pursuit
  assert.deepEqual(d.players.map(x=>x.hash),j.hashes)
  assert.deepEqual(d.players.map((x,i)=>[x.room,x.spawn,i===j.seat?null:x.hash]),base.start)
  assert.equal(j.home,d.rooms[d.players[j.seat].room])
  const summary=reach.analyze(d,j,ref)
  const orders=p.orders.filter(x=>x.press)
  const cars=p.orders.filter(x=>x.relay)
  assert.equal(end(summary).spawn,p.orders.reduce((n,o)=>n+o.cost,0))
  const sum=orders=>orders.reduce((n,o)=>n+o.cost,0)
  const statsAt=f=>{
    const counters=f.switchI.league[j.seat].pursuit
    const spent=sum(orders.filter(o=>o.tick<=f.tick))
    return {...counters,requested:counters.spent,spent}
  }
  const inside=statsAt(d.frames.at(-1))
  assert(inside.requested>=inside.spent)
  assert.equal(inside.orders,cars.length)
  assert.equal(inside.hits,p.hits)
  assert.equal(inside.turns,p.credits.length)
  const intel=Object.entries(p.press?.book||{}).map(([room,b])=>({
    room,seen:b.first,protected:!!b.protected,entry:b.entry??null,shots:b.hits,
    deployed:orders.filter(o=>o.target===room).map(o=>o.tick)
  }))
  const keys=new Set([...p.arrivals.map(r=>r[2]),...p.credits.map(r=>r[1]),...cars.map(x=>x.line)])
  const routes=[...keys].map(id=>{
    const list=p.arrivals.filter(r=>r[2]===id),credits=p.credits.filter(r=>r[1]===id)
    const runs=credits.map(c=>c[0])
    const times=[...runs,4000]
    return {room:list[0]?.[1]||p.orders.find(o=>o.line===id)?.target||null,line:id,
      cars:cars.filter(o=>o.line===id).map(o=>o.tick),arrivals:list.length,first:list[0]?.[0]??null,
      firstEmpty:list.find(o=>!o[3])?.[0]??null,credit:runs[0]??null,last:runs.at(-1)??null,
      gap:runs.length?Math.max(...runs.map((t,i)=>times[i+1]-t)):null,
      count:credits.length,total:credits.reduce((n,c)=>n+c[2],0)}
  })
  for(const s of summary.stages)s.actions=statsAt(d.frames[s.t/50])
  return {...summary,inside,intel,routes,secondOffers:p.relay?.second||0,firstOffers:p.relay?.first||0,
    raidOrders:orders.length,orders:cars.map(o=>[o.tick,o.target,o.cost])}
}
function table(matches){
  return arms.map((variant,i)=>{
    const rows=matches.map(m=>m.rows[i]),base=matches.map(m=>m.rows[0])
    const count=f=>rows.filter(f).length
    const mean=k=>avg(rows,r=>end(r)[k])
    const enemy=k=>Math.max(...rows[0].peers.map((_,p)=>avg(rows,r=>r.peers[p][k])))
    const peer=enemy('score'),score=mean('score')
    const delta=(get)=>avg(rows,get)-avg(base,get)
    return {variant,score,peer,lead:100*(score/peer-1),wins:count(r=>r.won),twenty:count(r=>r.twenty),
      rescued:count((r,n)=>worst.includes(matches[n].index)&&r.won),
      tail:avg(rows,r=>r.tail),net:mean('net'),lost:mean('lost'),local:mean('local'),
      mined:mean('mined'),delivered:mean('delivered'),decay:mean('decay'),military:mean('military'),
      floor:Math.min(...rows.map(r=>end(r).score)),ours:delta(r=>end(r).score),
      rival:delta(r=>Math.max(...r.peers.map(p=>p.score))),margin:delta(r=>r.gap),
      hit:count(r=>r.inside?.hits>0),fund:count(r=>r.inside?.orders>0),
      spent:avg(rows,r=>r.inside?.spent||0),damage:avg(rows,r=>r.inside?.damage||0),
      full:count(r=>r.twenty)===rows.length}
  })
}
function report(){
  const matches=original.map((j,index)=>{
    const rows=arms.map(a=>inspect(index,a))
    const lock=(variant)=>require('./pursuit-'+variant+'-lock.json').find(j=>j.index===index)
    assert.deepEqual(lock('Repeat').hashes,lock('Advance').hashes)
    assert.deepEqual(lock('Repeat').normalized,lock('Advance').normalized)
    return {index,seed:j.seed,rotation:j.rotation,home:rows[0].home,hard:worst.includes(index),rows}
  })
  const maps=[...new Set(matches.map(m=>m.seed))].map(seed=>({seed,table:table(matches.filter(m=>m.seed===seed))}))
  const scores=table(matches)
  // Keep the goal separate from a decision to spend more CPU on a longer match.
  const promote=scores.filter((s,i)=>i&&s.variant!=='Repeat'&&s.wins>scores[0].wins&&s.rescued>0&&
    maps.every(m=>m.table[i].margin>0&&m.table[i].net>=m.table[0].net*.92)).map(s=>s.variant)
  const both=(m,k)=>m.rows[4][k]&&m.rows[5][k]
  const repeat={wins:matches.filter(m=>both(m,'won')).length,twenty:matches.filter(m=>both(m,'twenty')).length,
    rescue:matches.filter(m=>m.hard&&both(m,'won')).length}
  return {matches,table:scores,maps,promote,repeat}
}
if(require.main===module){
  const result=report()
  require('./pool.cjs').saveOnce('pursuit-results.json',result)
  console.log('Long match candidates',result.promote)
}
module.exports={inspect,table,report,arms,worst}
