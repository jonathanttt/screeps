'use strict'
// node league/diagnostic/events.cjs [--write]
// Only the five frozen matches. No Clean, partial replay, or engine invocation.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {read}=require('../engine/score.cjs')
const {audit}=require('./report.cjs')
const plan=require('./plan.json')
const pct=(n,d)=>d?Math.round(10000*n/d)/100:null

// Observer stores only the last Extension service check of each tick.
// waived also includes checks that were loaded or already above threshold.
function counters(segments){
  const sum=fn=>segments.reduce((n,s)=>n+fn(s),0)
  const originalNotFull=sum(s=>s.builder.notFull||0),waived=sum(s=>s.waived||0)
  const ambiguous=segments.some(s=>s.waived&&s.builder.notFull)
  return {originalNotFull,waived,minGateBlocked:ambiguous?null:originalNotFull,
    rescueShots:sum(s=>s.rescueShots),escortRejected:sum(s=>s.blocked)}
}
function builders(frames,seat,home,from,to){
  let samples=0,present=0,carrying=0
  for(const f of frames){
    if(f.tick<from||f.tick>=to)continue
    const workers=f.creeps.filter(c=>c[0]===seat&&c[1]===home&&c[4]==='b')
    samples++
    if(workers.length)present++
    if(workers.some(c=>c[5]>0))carrying++
  }
  assert.equal(samples,(to-from)/50)
  return {samples,present,carrying,carryingPct:pct(carrying,samples),whenPresentPct:pct(carrying,present)}
}
function approval(b,limited){
  const {tick,name,dest,cost,recent,cap,exposed,premium,global,braking,urgent,paid,receipts,allowance}=b
  const withExposure=cap+(exposed?600:0)
  assert.equal(global,withExposure+premium)
  assert.equal(allowance,600+Math.floor(.4*Math.max(0,receipts)))
  assert(!b.reject&&recent+cost<=global)
  assert(!braking||urgent)
  // Which term first covers this order in the original global budget expression?
  const budgetRule=recent+cost<=cap?'cap':recent+cost<=withExposure?'exposed':'premium'
  const overLine=paid+cost>allowance
  if(limited)assert(!braking&&!overLine)
  return {tick,name,dest,cost,budgetRule,recent,cap,exposed,premium,global,braking,urgent,danger:b.danger,until:b.until,
    brakeOverride:braking&&urgent,lineRule:limited?'enforced':'observed',paid,receipts,allowance,overLine}
}
function normalize(d,job){
  const r=audit(d,job),dx=d.diagnostic,seat=d.league.roles[0],home=d.players[seat].room
  assert.equal(dx.clockOffset,0)
  assert.deepEqual(r.mismatch,[])
  const {early,middle,late}=dx.segments
  assert.deepEqual([early.ticks,middle.ticks,late.ticks],[5000,3000,2000])
  const limited=['Limit','Both'].includes(r.name)
  const orders=d.orders.filter(o=>o.tag==='escort')
  const escorts=dx.bids.filter(b=>b.tag==='escort').map((b,i)=>{
    const o=orders[i]
    assert.deepEqual([b.tick,b.dest,b.cost],[o.tick,o.target,o.cost])
    return approval(b,limited)
  })
  const counts=counters([early,middle,late])
  assert.equal(counts.escortRejected,dx.blocks.length)
  const rejectedBrake=dx.blocks.filter(([, ,reason])=>reason==='brake').length
  const rejectedCost=dx.blocks.filter(([, ,reason])=>reason==='cost').length
  assert.equal(counts.escortRejected,rejectedBrake+rejectedCost)
  const all={...counts,escorts:escorts.length,escortCost:escorts.reduce((sum,b)=>sum+b.cost,0),
    brakeOverrides:r.override,overLine:r.excess,rejectedBrake,rejectedCost,upgrades:r.upgrade,delivered:r.delivered}
  function window(stats,segments){
    const {from,to,delivered,upgrade,work,empty,emptyPct,episodes,recovered,median,
      measured300,restored300,escortCost}=stats
    const paid=escorts.filter(b=>b.tick>from&&b.tick<=to)
    assert.equal(escortCost,paid.reduce((sum,b)=>sum+b.cost,0))
    return {from,to,...counters(segments),builders:builders(d.frames,seat,home,from,to),
      escorts:paid.length,escortCost,upgrades:upgrade,delivered,work,empty,emptyPct,
      episodes,recovered,unrecovered:episodes-recovered,medianDelay:median,measured300,restored300}
  }
  // Never sum target-room back credits to reconstruct flow.delivered.
  const checkpoints=d.frames.map(f=>({tick:f.tick,upgrades:f.scores[seat].upgrades,delivered:f.flow[seat].delivered}))
  const segments=[early,middle,late].map((s,i)=>({from:[0,5000,8000][i],to:[5000,8000,10000][i],...counters([s])}))
  return {name:r.name,status:'complete',t1000:checkpoints[20],ext4:r.ext4,firstHeal:r.firstHeal,
    all,pressure:window(r.allPressure,[middle,late]),late:window(r.late,[late]),
    events:{segments,escorts,checkpoints,routeCredits:dx.credits,episodes:dx.episodes}}
}
function collect(dir=__dirname){
  const rows=plan.map(job=>{
    const name=job.versions[0],file=path.join(dir,'results',job.id+'.json.gz')
    if(!fs.existsSync(file)){
      const partial=fs.existsSync(path.join(dir,'scratch',job.id+'.partial.json.gz'))
      return {name,status:partial?'partial':fs.existsSync(file+'.lock')?'locked':'missing'}
    }
    const d=read(file)
    if(d.complete===false)return {name,status:'partial'}
    return normalize(d,job)
  })
  const base=rows.find(r=>r.name==='Base')?.events?.checkpoints
  // Check measured values independently of using a common measurement method.
  if(base)for(const row of rows)if(row.events){
    const first=key=>row.events.checkpoints.find((f,i)=>f.tick<=1000&&f[key]!==base[i][key])?.tick??null
    row.firstDifferenceThrough1000={upgrades:first('upgrades'),delivered:first('delivered')}
  }
  return {seed:plan[0].seed,rotation:plan[0].rotation,rows}
}
if(require.main===module){
  const args=process.argv.slice(2)
  if(args.length&&!(args.length===1&&args[0]==='--write'))throw Error('Usage: node league/diagnostic/events.cjs [--write]')
  const result=collect()
  if(args.length){
    const out=path.join(__dirname,'scratch','events.json')
    fs.mkdirSync(path.dirname(out),{recursive:true})
    const schema={windows:'events (from,to], builder samples [from,to) every 50 ticks',
      minGateBlocked:'last observed Extension builder check per tick, null if notFull overlap with waived unknown',
      budgetRule:'first sufficient cumulative term (cap, +600 if exposed, +premium)',
      lineRule:'enforced for Limit/Both, otherwise observed only. Rejection counts are ticks and brake takes precedence.',
      rescueShots:'accepted shots at armed threats near workers, by segment',
      checkpoints:'cumulative scores.upgrades and flow.delivered',
      routeCredits:'[tick,target,positive back delta] used only to time recovery',
      episodes:'attack to next same-target credit, null if unresolved at T10000'}
    fs.writeFileSync(out,JSON.stringify({schema,...result})+'\n')
  }
  console.log(JSON.stringify({...result,rows:result.rows.map(({events,...row})=>row)}))
}
module.exports={collect,normalize,counters,builders,approval}
