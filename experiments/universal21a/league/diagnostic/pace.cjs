'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {hash}=require('../four/map.cjs'),pool=require('./pool.cjs'),prev=require('./harbor.cjs')
const seeds=[796111759,890921702]
let cache
function challenger({from,m:source}){
  const m={...source,pace:fs.readFileSync(require.resolve('./pace-policy.js'),'utf8').replaceAll('\r\n','\n')}
  for(const key of ['u18remote','he_u18remote']){
    function edit(a,b){
      assert.equal(m[key].split(a).length,2,a)
      m[key]=m[key].replace(a,()=>b)
    }
    const order=' const {body,room,role,line,charge,reason,gain}=next'
    edit(order,` if(next.role==='rc'&&next.d&&next.charge>sp.room.energyAvailable&&
      ['scale','advance','replace'].includes(next.reason)){
   const {info,reach,risk}=groups[next.room]
   const d=next.d,now=Game.time
   const rv=units.filter(c=>c.memory.target===next.room)
   const runway=require('lease').runway(info,rv,Game.rooms[next.room],now,info.threat)
   const plan=require('pace')({
     price:next.charge,bank:sp.room.energyAvailable,reason:next.reason,gain:next.gain,
     safe:reach&&!risk&&!info.threat&&info.seen===now&&!info.until&&!info.foreign&&
       !(info.brake>now)&&policy==='open',
     protected:j.hold||j.floor||j.coverBid||j.due==='m'||j.due==='c'||
       healthy('c')<2||!healthy('u')||j.work<8,
     contested:d.contested,now,last:state.harbor?.[next.line]?.last,
     proven:info.back>=1500&&info.back>info.paid,runway,cycle:d.cycle,work:d.work,capacity:d.capacity
   })
   const audit=s.pace={room:next.room,reason:next.reason,bank:sp.room.energyAvailable,
     wanted:next.charge,stage:typeof plan==='string'?plan:'fit'}
   if(audit.stage==='fit'){
     Object.assign(audit,{reserved:plan.reserved,gap:plan.gap,actual:plan.cost})
     next.body=[...Array(plan.pairs).fill(CARRY),...Array(plan.pairs).fill(MOVE)]
     next.charge=plan.cost
     next.gain=plan.gain
   }
 }
`+order)
    const mark=' const memory={role,remote:true,v13e:true,home,target:room,line}'
    edit(mark,mark+"\n if(s.pace?.stage==='fit')memory.pace={reason,wanted:s.pace.wanted,reserved:s.pace.reserved}")
    const settlement='  i.back+=n;i.last=Game.time'
    edit(settlement,settlement+`
  if(m.pace){
    const book=state.paceIncome||(state.paceIncome={advance:0,scale:0,replace:0})
    book[m.pace.reason]+=n
  }`)
  }
  const id=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,'*')])))
  return {from,id,m}
}
function roster(){
  if(cache)return cache
  const {Dividend,Lifeline,Harbor}=prev.roster()
  return cache={Dividend,Lifeline,Harbor,Pace:challenger(Harbor)}
}
function build(seed,rotation){
  const g=roster(),{r,job}=pool.build(seed,rotation,Object.keys(g),g)
  r.league.variant='Pace'
  job.id=['Pace',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(){
  const original=require('./harbor-lock.json')[0]
  const jobs=seeds.flatMap(seed=>[0,1,2,3].map(r=>build(seed,r).job))
  for(const j of jobs){
    assert.equal(j.ticks,20000)
    assert.equal(j.terrain,jobs.find(o=>o.seed===j.seed).terrain)
    assert.deepEqual(j.normalized,jobs[0].normalized)
    assert.deepEqual(j.normalized.slice(0,3),original.normalized.slice(1))
  }
  for(const seed of seeds)for(let i=0;i<4;i++){
    assert.deepEqual(jobs.filter(o=>o.seed===seed).map(o=>o.roles[i]).sort(),[0,1,2,3])
  }
  return jobs
}
const blank=()=>({budget:0,unsafe:0,receipts:0,price:0,covered:0,fit:0,
  count:0,reserved:0,paid:0,wanted:0,returned:0,
  advance:0,scale:0,replace:0,advancePaid:0,scalePaid:0,replacePaid:0,
  advanceBack:0,scaleBack:0,replaceBack:0})
function tracker(i){
  const seen=new Set(),a=blank()
  let first=null,last=null
  return ({all,owner,tick,mem,switchI,C})=>{
    const m=mem[i],s=m.v13eStatus?.remote
    if(s?.tick===tick&&s.pace){
      const t=s.pace
      assert(Object.hasOwn(a,t.stage))
      a[t.stage]++
      last={...t,at:tick}
    }
    for(const c of all){
      if(c.type!=='creep'||!c.spawning||seen.has(c._id)||owner(c)!==i)continue
      seen.add(c._id)
      const row=m.creeps?.[c.name]?.pace
      if(!row)continue
      const paid=c.body.reduce((n,b)=>n+C.BODYPART_COST[b.type],0)
      assert(paid>=300&&paid<row.wanted)
      a.count++
      if(row.reserved)a.reserved++
      a.paid+=paid
      a.wanted+=row.wanted
      a[row.reason]++
      a[row.reason+'Paid']+=paid
      first??=tick
    }
    if(tick===1||tick%50===0){
      a.returned=0
      for(const reason of ['advance','scale','replace']){
        a[reason+'Back']=m.v13e?.outposts?.paceIncome?.[reason]||0
        a.returned+=a[reason+'Back']
      }
      switchI.league[i].pace={...a,first,last}
    }
  }
}
function costs(d,i){
  const f=d.frames.at(-1),data={...require('./wing.cjs').costs(d,i),truckSpend:f.cost[i].remoteCars}
  if(d.players[i].version!=='Pace')return data
  const a=f.switchI.league[i].pace
  assert(a.fit>=a.count&&a.count===a.advance+a.scale+a.replace)
  assert(a.paid===a.advancePaid+a.scalePaid+a.replacePaid&&a.paid<=data.truckSpend)
  return {...data,pace:a}
}
function summarize(rows){
  const out=require('./masters.cjs').summarize(rows,Object.keys(roster()),seeds)
  for(const map of out.maps){
    const c=map.table[3],totals=c.pace=blank()
    const legs=rows.filter(r=>r.seed===map.seed&&r.version===c.version)
    for(const leg of legs)for(const k of Object.keys(totals))totals[k]+=leg.pace[k]
    c.gates.parent=map.table.slice(0,3).every(p=>c.weakest>=p.weakest&&c.floor>=p.floor&&c.lost<=p.lost)
    c.gates.funded=legs.filter(s=>s.pace.count>0).length>=2&&totals.returned>totals.paid
    if(!c.gates.parent||!c.gates.funded)map.passes=map.passes.filter(v=>v!==c.version)
  }
  out.repeat=out.repeat.filter(v=>out.maps.every(m=>m.passes.includes(v)))
  out.byTwenty=out.byTwenty.filter(v=>out.repeat.includes(v))
  return out
}
if(require.main===module)pool.saveOnce('pace-lock.json',plan())
module.exports={seeds,roster,build,plan,challenger,tracker,costs,summarize}
