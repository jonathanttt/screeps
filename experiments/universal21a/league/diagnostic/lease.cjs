'use strict'
const assert=require('node:assert/strict')
const {hash}=require('../four/map.cjs')
const seeds=[432489837,498701735]
const versions=['RallyFix','Renew','Horizon','Lease']
// All forecasts use only player-visible data. Never change info.reserved:
// it is the actual banked time, not the remaining lifetime of a worker.
function policy(){
  function holder(team,room){
    if(!room?.controller)return
    return team.find(c=>c.memory.role==='rv'&&!c.spawning&&!c.memory.withdrawn&&
      c.room.name===room.name&&c.pos.isNearTo(room.controller)&&c.getActiveBodyparts('claim')>0)
  }
  function runway(info,team,room,now,power){
    if(info.foreign||!info.reserved||info.seen!==now||power||!room)return 0
    const live=holder(team,room)
    if(!live)return 0
    return Math.max(0,live.ticksToLive-20)
  }
  // Only accelerate a replacement that's already profitable on this room's
  // installed miners and trucks. No credit for other hypothetical purchases.
  function renew(info,team,room,lines,now,power,guard){
    if(!room||info.seen!==now||!info.ctrl||!info.reserved||info.foreign||
       info.strikes||info.until||info.brake>now||power>guard||!info.last||now-info.last>260||
       info.back<3000||info.back<1.5*info.paid||info.ctrl.cost>130)return
    const lead=info.ctrl.cost+6+35
    const c=holder(team,room)
    if(!c||c.ticksToLive>lead||info.reserved>lead||
       team.some(a=>a!==c&&a.memory.role==='rv'&&(a.spawning||a.ticksToLive>lead)))return
    let best,gain=0
    for(const l of lines){
      if(l.avoid||!l.d.miners||l.d.cycle>200)continue
      const life=Math.min(600-info.ctrl.cost-20,Math.max(0,...l.crew.filter(x=>x.memory.role==='rm')
        .map(x=>x.ticksToLive))-lead)
      if(life<=0)continue
      // A single reservation benefits both sources. Sum only the additional
      // ore that surviving trucks can return before their own expiry.
      const trucks=l.crew.filter(x=>x.memory.role==='rc'&&x.ticksToLive>lead+l.d.cycle)
      let value=0
      for(let t=l.d.cycle;t<=life;t+=l.d.cycle){
        const cargo=trucks.reduce((n,x)=>n+(x.ticksToLive>lead+t?50*x.getActiveBodyparts('carry'):0),0)
        const work=l.crew.reduce((n,x)=>n+(x.memory.role==='rm'&&x.ticksToLive>lead+t?x.getActiveBodyparts('work'):0),0)
        value+=Math.max(0,Math.min(10*l.d.cycle,work*2*l.d.cycle,cargo)-5*l.d.cycle)
      }
      if(value>0){
        gain+=Math.floor(value*(power ? .65 : .88)*(l.d.contested ? .82 : 1))
        if(!best)best=l
      }
    }
    if(gain>650)return {gain:gain-650,line:best}
  }
  function truck(d,pairs,horizon,steps){
    if(!horizon||d.contested||!d.miners||d.cycle<=0||d.work<3)return false
    const trips=Math.floor((horizon-6*pairs-steps)/d.cycle)
    const gap=Math.min(10,2*d.work)*d.cycle-d.capacity
    return trips>0&&Math.min(gap,pairs*50)*trips*.88>pairs*100
  }
  function dig(d,horizon,src){
    if(d.contested||d.cycle<=0||horizon<=src.cost*3+100)return false
    const trips=Math.floor((horizon-24-2*src.cost)/d.cycle)
    const extra=Math.min(d.capacity,10*d.cycle)-6*d.cycle
    return trips>0&&extra*trips*.88>200
  }
  function audit(key){
    const s=Memory.leaseAudit ||= {}
    s[key]=(s[key]||0)+1
  }
  return {renew,runway,truck,dig,audit}
}
function apply(base,renew,expand){
  const m={...base,lease:'module.exports=('+policy.toString().replaceAll('\r\n','\n')+')()'}
  for(const key of ['u18remote','he_u18remote']){
    const patch=(a,b)=>{
      assert.equal(m[key].split(a).length,2,key+' '+a)
      m[key]=m[key].replace(a,()=>b)
    }
    if(renew){
      const hook='  info.value=best'
      patch(hook,`  if(cap>=650&&ready&&!recall&&reach&&!j.floor&&!j.due&&healthy('c')>=2&&healthy('u')&&
       state.delivered-state.reinvest>=650&&!bids.some(b=>b.room===name&&b.role==='rv')){
    const bid=require('lease').renew(info,team,room,all,now,power,guard)
    if(bid){
      require('lease').audit('renewBids')
      bids.push({room:name,body:[CLAIM,MOVE],role:'rv',line:bid.line.source.id,d:bid.line.d,
        charge:650,debit:650,gain:bid.gain,reason:'renew',rank:850,bundle:true,lease:'renew'})
    }
  }
`+hook)
    }
    if(expand){
      const needle='  const all=lines(info,useful)'
      patch(needle,needle+`
  const lease=require('lease')
  const runway=lease.runway(info,team,room,now,power)
  if(runway>info.reserved)lease.audit('projected')`)
      const old='info.reserved>src.cost*3+100'
      patch('   const dig=cap>=650&&info.back>=1100&&!risk&&'+old+'?',`   let extraCar=false
   const heavy=cap>=650&&info.back>=1100&&!risk&&!(${old})&&lease.dig(d,runway,src)
   const dig=cap>=650&&info.back>=1100&&!risk&&(${old}||heavy)?`)
      patch("require('kPlus').remoteBid))","(dd,count)=>require('kPlus').remoteBid(dd,count)||(extraCar=lease.truck(dd,count,runway,src.cost))))")
      const add='    bids.push({role,room:name,body,gain,reason,line:src.id,charge,debit,d,'
      patch(add,`    const marker=role==='rm'&&heavy?'dig':role==='rc'&&extraCar?'truck':null
    if(marker)lease.audit(marker+'Bids')
`+add+'lease:marker,')
    }
    patch('bundle:!!next.bundle,covered:', 'lease:next.lease,bundle:!!next.bundle,covered:')
    patch(' i.paid+=a.cost'," if(a.lease)require('lease').audit(a.lease+'Paid')\n i.paid+=a.cost")
  }
  return m
}
let templates
function roster(){
  if(templates)return templates
  const original=require('./captain.cjs').roster().RallyFix
  const {m:base,from}=original
  templates={RallyFix:original}
  for(const v of versions.slice(1)){
    const m=apply(base,v!=='Horizon',v!=='Renew')
    const id=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,'*')])))
    templates[v]={m,id,from}
  }
  return templates
}
function build(seed,rotation){
  const {r,job}=require('./pool.cjs').build(seed,rotation,[...versions],roster())
  r.league.variant='Lease'
  job.id=['Lease',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(){
  const jobs=seeds.flatMap(seed=>[0,1,2,3].map(rot=>build(seed,rot).job))
  for(const j of jobs){
    assert.equal(j.ticks,20000)
    assert.equal(j.terrain,jobs.find(k=>k.seed===j.seed).terrain)
    assert.deepEqual(j.normalized,jobs[0].normalized)
    assert.equal(j.normalized[0],require('./captain-lock.json')[0].normalized[0])
  }
  for(const seed of seeds)for(let k=0;k<4;k++)
    assert.deepEqual(jobs.filter(j=>j.seed===seed).map(j=>j.roles[k]).sort(),[0,1,2,3])
  return jobs
}
function summarize(rows){
  assert.equal(rows.length,32)
  const maps=seeds.map(seed=>{
    const table=versions.map(version=>{
      const seats=rows.filter(r=>r.seed===seed&&r.version===version)
      assert.deepEqual(seats.map(r=>r.seat).sort(),[0,1,2,3])
      const avg=k=>seats.reduce((s,r)=>s+r[k],0)/4
      const sum=k=>seats.reduce((s,r)=>s+(r.leaseAudit[k]||0),0)
      return {version,growth:avg('growth'),weakest:Math.min(...seats.map(r=>r.growth)),
        tail:avg('tail'),floor:Math.min(...seats.map(r=>r.tail)),delivery:avg('delivered'),
        upgrades:avg('upgrades'),lost:-avg('survival'),renew:sum('renewPaid'),dig:sum('digPaid'),truck:sum('truckPaid')}
    })
    const [base]=table
    const passes=table.slice(1).filter(r=>r.growth>base.growth&&r.tail>base.tail&&r.floor>=base.floor&&
      r.weakest>=base.weakest&&(r.version==='Horizon'||r.renew>0)&&(r.version==='Renew'||r.dig+r.truck>0)).map(r=>r.version)
    return {seed,table,passes}
  })
  return {maps,repeat:versions.slice(1).filter(v=>maps.every(m=>m.passes.includes(v))),rows}
}
if(require.main===module)require('./pool.cjs').saveOnce('lease-lock.json',plan())
module.exports={policy,apply,build,plan,summarize,roster}
