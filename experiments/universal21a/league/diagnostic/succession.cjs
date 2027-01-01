'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {hash}=require('../four/map.cjs'),pool=require('./pool.cjs'),life=require('./lifeline.cjs')
const seeds=[782066579,908723415]
let cache
function challenger({from,m:source}){
  const m={...source,succession:fs.readFileSync(require.resolve('./succession-policy.js'),'utf8').replaceAll('\r\n','\n')}
  for(const key of ['u18remote','he_u18remote']){
    const patch=(a,b)=>{
      assert.equal(m[key].split(a).length,2)
      m[key]=m[key].replace(a,()=>b)
    }
    const end="    add('rc',due?'replace':'scale',carrier,q.scale,!cargo?900:due?400:50)\n   }"
    patch(end,end+`
   else if(miners&&!risk&&proven&&!recall&&policy==='open'&&!j.floor&&!j.coverBid&&
           healthy('c')>=2&&healthy('u')&&j.work>=8){
    const plan=require('succession')(d,src,l.crew,pending,rate,quality,cap,ready,info,now)
    if(plan){
      const body=[...Array(plan.pairs).fill(CARRY),...Array(plan.pairs).fill(MOVE)]
      const before=bids.length
      add('rc','advance',body,plan.gain,400)
      if(bids.length>before){
        s.advances=(s.advances||0)+1
        s.firstPlan??={line:src.id,room:name,retiring:plan.retiring,horizon:plan.horizon}
      }
    }
   }`)
    const at=' const previous=state.target'
    patch(at," if(offer?.reason==='advance')s.advanceOffer=offer.charge\n"+at)
    const mark=" const memory={role,remote:true,v13e:true,home,target:room,line}"
    patch(mark,mark+"\n if(reason==='advance'){memory.advance=true;s.advanceAttempt=charge}")
  }
  const id=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,'*')])))
  return {from,id,m}
}
function roster(){
  if(cache)return cache
  const {Eight,Dividend,Lifeline}=life.roster()
  return cache={Eight,Dividend,Lifeline,Succession:challenger(Lifeline)}
}
function build(seed,rotation){
  const g=roster(),{r,job}=pool.build(seed,rotation,Object.keys(g),g)
  r.league.variant='Succession'
  job.id=['Succession',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(){
  const jobs=seeds.flatMap(seed=>[0,1,2,3].map(rot=>build(seed,rot).job))
  const ref=require('./landing-lock.json')[0]
  for(const j of jobs){
    assert.equal(j.ticks,20000)
    assert.equal(j.terrain,jobs.find(k=>k.seed===j.seed).terrain)
    assert.deepEqual(j.normalized,jobs[0].normalized)
    assert.deepEqual(j.normalized.slice(0,3),ref.normalized.slice(0,3))
  }
  for(const seed of seeds)for(let k=0;k<4;k++)
    assert.deepEqual(jobs.filter(j=>j.seed===seed).map(j=>j.roles[k]).sort(),[0,1,2,3])
  return jobs
}
function tracker(){
  let prev=new Map()
  const born=new Set()
  const totals=Array.from({length:4},()=>({born:0,entered:0,expired:0,hit:0,other:0,changed:0,
     offered:0,chosen:0,tried:0,advanced:0,paid:0,first:null,advancedReturns:0,
     due:0,busy:0,hold:0,home:0,cleared:0,free:0}))
  return ({all,owner,mem,tick,logs,C,switchI,result})=>{
    const next=new Map(),hit=new Set(),busy=new Set()
    for(const raw of logs){
      if(!raw||raw==='[]')continue
      for(const e of Array.isArray(raw)?raw:JSON.parse(raw))
        if(e.event===C.EVENT_ATTACK&&e.data.damage>0)hit.add(e.data.targetId)
    }
    for(const c of all){
      if(!['creep','spawn'].includes(c.type))continue
      const i=owner(c),m=mem[i]
      if(!m)continue
      if(c.type==='spawn'){if(c.spawning)busy.add(i);continue}
      const info=m.creeps?.[c.name],s=totals[i]
      if(info?.role!=='rc'){
        if(prev.has(c._id))s.changed++
        continue
      }
      if(c.spawning){
        if(!born.has(c._id)){
          born.add(c._id)
          s.born++
          if(info.advance){
            s.first??=tick;s.advanced++
            s.paid+=c.body.reduce((n,b)=>n+C.BODYPART_COST[b.type],0)
          }
        }
        continue
      }
      const home=result.rooms[result.players[i].room],inside=c.room===home
      const old=prev.get(c._id)
      if(!old)s.entered++
      if(info.advance&&old&&!old.inside&&inside&&c.store?.energy)s.advancedReturns++
      next.set(c._id,{i,inside,age:c.ageTime})
    }
    for(const [id,c] of prev){
      if(next.has(id))continue
      if(all.some(o=>o._id===id))continue
      const s=totals[c.i]
      if(hit.has(id))s.hit++
      else if(c.age===tick+1)s.expired++
      else s.other++
    }
    prev=next
    for(const [i,m]of mem.entries()){
      const a=totals[i],v=m.v13eStatus,r=v?.remote,j=m.v21i?.j
      if(r?.tick===tick){
        if(r.advances)a.offered++
        if(r.advanceOffer)a.chosen++
        if(r.advanceAttempt)a.tried++
      }
      if(j?.due==='rc')a.due++
      if(r?.spawned==='rc')a.cleared++
      else if(v?.wartime?.pause||v?.wartime?.restart||v?.wartime?.blockRemote||r?.policy==='recall'||
          r?.policy!=='open'&&!['route','watch','loss'].includes(v?.decision?.reason))a.hold++
      else if(!r?.ready||j?.floor||j?.coverBid)a.home++
      else if(busy.has(i))a.busy++
      else a.free++
      if(tick===1||tick%50===0)switchI.league[i].succession={...a}
    }
  }
}
function costs(d,i){
  const f=d.frames.at(-1),s=f.switchI.league[i].succession
  assert.equal(s.born,f.cost[i].remoteCarCount)
  assert.equal(s.entered-s.expired-s.hit-s.other-s.changed,f.creeps.filter(c=>c[0]===i&&c[4]==='rc').length)
  assert.equal(s.home+s.busy+s.hold+s.free+s.cleared,d.limit)
  assert(s.offered>=s.chosen&&s.chosen>=s.tried&&s.tried>=s.advanced)
  if(!['Succession','Harbor'].includes(d.players[i].version))assert.equal(s.advanced,0)
  return {...require('./wing.cjs').costs(d,i),renew:s,truckSpend:f.cost[i].remoteCars}
}
function summarize(rows,versions=Object.keys(roster())){
  const out=require('./masters.cjs').summarize(rows,versions,seeds)
  for(const m of out.maps){
    for(const t of m.table){
      const arms=rows.filter(r=>r.seed===m.seed&&r.version===t.version)
      t.renew=Object.fromEntries(Object.keys(arms[0].renew).filter(k=>k!=='first')
        .map(k=>[k,arms.reduce((n,r)=>n+r.renew[k],0)]))
      t.renew.truckSpend=arms.reduce((n,r)=>n+r.truckSpend,0)/4
    }
    const p=m.table[2],c=m.table[3]
    c.gates.trigger=c.renew.advanced>0&&c.renew.advancedReturns>0
    c.gates.parent=c.weakest>=p.weakest&&c.floor>=p.floor&&c.lost<=p.lost
    if(!c.gates.parent||!c.gates.trigger)m.passes=m.passes.filter(v=>v!==versions[3])
  }
  out.repeat=out.repeat.filter(v=>out.maps.every(m=>m.passes.includes(v)))
  out.byTwenty=out.byTwenty.filter(v=>out.repeat.includes(v))
  return out
}
if(require.main===module)pool.saveOnce('succession-lock.json',plan())
module.exports={seeds,build,plan,roster,tracker,costs,summarize,challenger}
