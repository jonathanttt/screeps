'use strict'
const assert=require('node:assert/strict')
const seeds=[729077824,468824384],versions=['Rally','Capacity','Yield','Reinvest']
function policy(){
  // Retain every ordinary bid. Value the extra production at double rate
  // only during confirmed reservation time, after spawn and travel.
  function marginal(d,pairs,reserved,travel){
    if(!(d.work>=3&&d.cycle>0&&pairs>=1&&reserved>0))return false
    const horizon=Math.min(1200,reserved-6*pairs-travel)
    const trips=Math.floor(horizon/d.cycle)
    if(trips<=0)return false
    const room=Math.max(0,Math.min(10,d.work*2)*d.cycle-d.capacity)
    return Math.min(room,50*pairs)*trips>100*pairs
  }
  function extra(original,info,steps){
    return (d,pairs)=>{
      if(original(d,pairs))return true
      if(info.foreign||!marginal(d,pairs,info.reserved-(Game.time-info.seen),steps))return false
      const tally=Memory.reinvest ||= {}
      tally.passes=(tally.passes||0)+1
      return true
    }
  }
  // An eligible, profitable bid actually failed to fit in the room's bank.
  // No waiting on a bid that is stale, unsafe, or larger than capacity.
  function note(next,room,j){
    if(!['rc','rm'].includes(next.role)||j.floor||j.due||j.hold||j.coverBid||
        !(next.gain>0&&next.charge>room.energyAvailable&&next.charge<=room.energyCapacityAvailable))return
    const tally=Memory.reinvest ||= {}
    tally.at=Game.time
    tally.charge=next.charge
  }
  function defer(s,j,e,work,level,now){
    return !!(level>=3&&level<8&&work>=15&&s?.at===now&&j&&!j.floor&&!j.due&&!j.hold&&!j.coverBid&&
      Number.isFinite(e?.rate)&&e.rate<.9*work&&e.stock<5*work)
  }
  function wait(work,level){
    const s=Memory.reinvest
    if(!defer(s,Memory.v21i?.j,Memory.v13eStatus?.economy,work,level,Game.time))return false
    s.waits=(s.waits||0)+1
    return true
  }
  return {marginal,extra,note,defer,wait}
}
function apply(src,v){
  assert(versions.includes(v))
  if(v==='Rally')return src
  const m={...src,capital:'module.exports=('+policy.toString().replaceAll('\r\n','\n')+')()'}
  const patch=(k,before,after)=>{
    assert.equal(m[k].split(before).length,2,k+' '+before)
    m[k]=m[k].replace(before,()=>after)
  }
  // Only change the post-opening E branch. The military and recovery
  // decisions, opening, physical truck sizes and fleet assignment are frozen.
  if(v!=='Yield')patch('he_u18remote',"require('kPlus').remoteBid))",
    "require('capital').extra(require('kPlus').remoteBid,info,src.cost)))")
  if(v!=='Capacity'){
    patch('he_u18remote',' const commit=()=>{',` require('capital').note(next,sp.room,j)
 const commit=()=>{`)
    patch('he_u16scale','    if(slot>=seatCount||work>=target)return',
      "    if(slot>=seatCount||work>=target)return\n    if(require('capital').wait(work,room.controller.level))return")
  }
  return m
}
function build(seed,rotation){
  const pool=require('./pool.cjs'),{hash}=require('../four/map.cjs')
  const {m:base,from}=pool.template('Rally'),extra={}
  for(const version of versions.slice(1)){
    const m=apply(base,version)
    const id=hash(Object.fromEntries(Object.entries(m).map(([n,s])=>[n,s.replaceAll(from,'*')])))
    extra[version]={m,id,from}
  }
  const {r,job}=pool.build(seed,rotation,[...versions],extra)
  r.league.variant='Invest'
  job.id=['Invest',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(){
  const jobs=seeds.flatMap(seed=>[0,1,2,3].map(rot=>build(seed,rot).job))
  for(const j of jobs){
    assert.equal(j.terrain,jobs.find(k=>k.seed===j.seed).terrain)
    assert.deepEqual(j.normalized,jobs[0].normalized)
    assert.equal(j.normalized[0],require('./cup.json')[0].normalized[0])
  }
  for(const seed of seeds)for(const k of [0,1,2,3])
    assert.deepEqual(jobs.filter(j=>j.seed===seed).map(j=>j.roles[k]).sort(),[0,1,2,3])
  return jobs
}
function summarize(rows){
  const maps=seeds.map(seed=>{
    const table=versions.map(version=>{
      const cells=rows.filter(r=>r.seed===seed&&r.version===version)
      assert.deepEqual(cells.map(r=>r.seat).sort(),[0,1,2,3])
      const mean=k=>cells.reduce((n,c)=>n+c[k],0)/4
      const low=k=>Math.min(...cells.map(c=>c[k]))
      return {version,growth:mean('growth'),tail:mean('tail'),low:low('growth'),floor:low('tail'),
        delivery:mean('delivered'),dead:mean('dead'),passes:mean('passes'),waits:mean('waits')}
    })
    const [base,cap,yielding,both]=table
    for(const s of table.slice(1)){
      s.advantage=s.growth/base.growth-1
      s.pass=s.growth>base.growth&&s.tail>base.tail&&s.low>=base.low&&s.floor>=base.floor&&
        (s===yielding||s.passes>0)&&(s===cap||s.waits>0)
    }
    const effects={}
    for(const k of ['growth','tail','delivery'])effects[k]={
      capacity:(cap[k]-base[k]+both[k]-yielding[k])/2,
      yield:(yielding[k]-base[k]+both[k]-cap[k])/2,
      interaction:both[k]-cap[k]-yielding[k]+base[k]}
    return {seed,table,effects}
  })
  const repeat=versions.slice(1).filter(v=>maps.every(m=>m.table.find(s=>s.version===v).pass))
  return {maps,repeat,rows}
}
if(require.main===module)require('./pool.cjs').saveOnce('reinvest-lock.json',plan())
module.exports={build,plan,policy,apply,summarize}
