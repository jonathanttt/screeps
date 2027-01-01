'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {hash}=require('../four/map.cjs'),pool=require('./pool.cjs'),prev=require('./succession.cjs')
const original=require('./succession-lock.json')
const seeds=prev.seeds
let cache
function challenger({from,m:source}){
  const m={...source,harbor:fs.readFileSync(require.resolve('./harbor-policy.js'),'utf8').replaceAll('\r\n','\n')}
  for(const key of ['u18remote','he_u18remote']){
    const patch=(a,b)=>{
      assert.equal(m[key].split(a).length,2,a)
      m[key]=m[key].replace(a,()=>b)
    }
    patch('  i.back+=n;i.last=Game.time',`  i.back+=n;i.last=Game.time
  require('harbor').credit(state.harbor||(state.harbor={}),m.line,n,Game.time,m.harbor)`)
    patch('\n confirm(sp,state)',"\n s.checks=[]\n confirm(sp,state)")
    const skip='   if(info.until||!reach||l.avoid||d.cycle>250||cap<300)continue'
    patch(skip,`   const plan=require('succession')(d,src,l.crew,pending,rate,quality,cap,ready,info,now)
   const check=require('harbor').inspect({d,cap,crew:l.crew,plan,policy,
     reason:Memory.v13eStatus.decision.reason,now,info,rooms,receipts:state.harbor?.[d.id],
     local:healthy('c')>=2&&healthy('u')&&j.work>=8,reach,ready,rate,risk,proven,miners,
     hold:j.floor||j.coverBid,avoid:l.avoid})
   if(check)s.checks.push(check)
`+skip)
    const add="    add('rc',due?'replace':'scale',carrier,q.scale,!cargo?900:due?400:50)"
    patch(add,add+"\n    if(check)check.stage='ordinary'")
    patch("miners&&!risk&&proven&&!recall&&policy==='open'&&!j.floor&&!j.coverBid&&",
      "miners&&!risk&&proven&&!recall&&(policy==='open'||check?.stage==='route')&&!j.floor&&!j.coverBid&&")
    patch("\n    const plan=require('succession')(d,src,l.crew,pending,rate,quality,cap,ready,info,now)\n    if(plan){","\n    if(plan){")
    patch('        s.advances=(s.advances||0)+1',`        s.advances=(s.advances||0)+1
        if(check)check.bid=true
        if(check?.stage==='route')bids[bids.length-1].harbor=true`)
    patch(" if(offer?.reason==='advance')s.advanceOffer=offer.charge",` if(offer?.reason==='advance'){
   s.advanceOffer=offer.charge
   s.selected=offer.line
 }`)
    patch("if(reason==='advance'){memory.advance=true;s.advanceAttempt=charge}",`if(reason==='advance'){
   memory.advance=true;s.advanceAttempt=charge
   if(next.harbor){memory.harbor=true;s.short=sp.room.energyAvailable<charge}
 }`)
  }
  const id=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,'*')])))
  return {from,id,m}
}
function roster(){
  if(cache)return cache
  const {Eight,Dividend,Lifeline,Succession}=prev.roster()
  return cache={Eight,Dividend,Lifeline,Harbor:challenger(Succession)}
}
function build(seed,rotation){
  const g=roster(),{r,job}=pool.build(seed,rotation,Object.keys(g),g)
  r.league.variant='Harbor'
  job.id=['Harbor',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(){
  return original.map(o=>{
    const j=build(o.seed,o.rotation).job
    for(const k of ['seed','terrain','ticks','rotation','roles'])assert.deepEqual(j[k],o[k])
    assert.deepEqual(j.normalized.slice(0,3),o.normalized.slice(0,3))
    return j
  })
}
const stages=['reach','ordinary','mine','risk','profit','home','price','policy','unsafe','cold','open','route']
const empty=()=>Object.fromEntries([...stages,'bid','selected','attempt','short','started','paid','tagged','returns'].map(k=>[k,0]))
function tracker(i){
  const total=empty(),lines={},born=new Set(),seen=new Set()
  let last=null,first=null
  return ({tick,all,mem,owner,switchI,result})=>{
    const m=mem[i],s=m.v13eStatus?.remote,out=m.v13e?.outposts
    function line(id){return lines[id]??={...empty(),line:id}}
    function inc(row,key,n=1){
      assert(Number.isFinite(row[key]),key)
      row[key]+=n
      total[key]+=n
    }
    let firstCheck=null
    if(s?.tick===tick)for(const check of s.checks||[]){
      const row=line(check.line)
      row.room=check.room
      inc(row,check.stage)
      if(check.stage==='route'&&check.bid){
        inc(row,'bid')
        if(s.selected===check.line){
          inc(row,'selected')
          if(s.advanceAttempt){
            inc(row,'attempt')
            if(s.short)inc(row,'short')
          }
        }
      }
      if(!firstCheck||check.stage==='route'&&firstCheck.stage!=='route'||check.stage===firstCheck.stage&&check.ttl<firstCheck.ttl)firstCheck=check
    }
    const home=result.rooms[result.players[i].room]
    for(const c of all){
      if(c.type!=='creep'||owner(c)!==i)continue
      const info=m.creeps?.[c.name]
      if(!info?.harbor)continue
      const row=line(info.line)
      if(c.spawning){
        if(!born.has(c._id)){
          born.add(c._id)
          inc(row,'started')
          const price=c.body.length*50
          inc(row,'paid',price)
          first??=tick
          last={at:tick,room:info.target,price}
        }
        continue
      }
      if(c.room!==home)seen.add(c._id)
      else if(seen.delete(c._id)&&c.store?.energy)inc(row,'returns')
    }
    if(tick===1||tick%50===0){
      for(const [id,r] of Object.entries(out?.harbor||{})){
        const row=line(id)
        row.credit=r.total
        inc(row,'tagged',r.tagged-row.tagged)
      }
      switchI.league[i].harbor={...total,first,last,check:firstCheck}
    }
    if(tick===result.limit)result.harbor=Object.values(lines)
  }
}
if(require.main===module)pool.saveOnce('harbor-lock.json',plan())
function costs(d,i){
  const data=prev.costs(d,i)
  if(d.players[i].version!=='Harbor')return data
  const a=d.frames.at(-1).switchI.league[i].harbor
  for(const k of Object.keys(empty()))assert.equal(d.harbor.reduce((s,r)=>s+r[k],0),a[k])
  assert(a.route>=a.bid&&a.bid>=a.selected&&a.selected>=a.attempt&&a.attempt>=a.started+a.short)
  assert(a.started<=data.renew.advanced&&a.paid<=data.renew.paid)
  return {...data,alert:a,lanes:d.harbor}
}
function summarize(rows){
  const verdict=prev.summarize(rows,Object.keys(roster()))
  const old=require('./succession-results.json').rows
  for(const map of verdict.maps){
    const chosen=rows.filter(r=>r.seed===map.seed&&r.version==='Harbor')
    const totals=empty()
    for(const r of chosen){
      for(const k of Object.keys(totals))totals[k]+=r.alert[k]
      const a=old.find(o=>o.seed===r.seed&&o.rotation===r.rotation&&o.version==='Succession')
      assert.equal(a.seat,r.seat)
      r.vsOld={growth:r.growth-a.growth,delivery:r.delivered-a.delivered,tail:r.tail-a.tail,
        trucks:r.truckSpend-a.truckSpend,loss:a.survival-r.survival}
    }
    const c=map.table[3]
    c.alert=totals
    c.gates.investment=totals.started>0&&totals.tagged>totals.paid
    if(!c.gates.investment)map.passes=map.passes.filter(v=>v!==c.version)
  }
  verdict.repeat=verdict.repeat.filter(v=>verdict.maps.every(m=>m.passes.includes(v)))
  verdict.byTwenty=verdict.byTwenty.filter(v=>verdict.repeat.includes(v))
  return verdict
}
module.exports={seeds,roster,build,plan,tracker,stages,challenger,costs,summarize}
