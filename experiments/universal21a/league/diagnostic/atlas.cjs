'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {hash}=require('../four/map.cjs')
const seeds=[624741138,504520727]
const versions=['Horizon','Survey','Market','Atlas']
function apply(base,survey,invest){
  const m={...base,atlas:fs.readFileSync(require.resolve('./atlas-policy.js'),'utf8').replaceAll('\r\n','\n')}
  function patch(key,a,b){
    assert.equal(m[key].split(a).length,2,key+' '+a)
    m[key]=m[key].replace(a,()=>b)
  }
  patch('block',' const flank=Memory.flank',` require('atlas').begin(home,neighbors,book,Game.rooms,exits,now)
 const flank=Memory.flank`)
  if(survey){
    patch('block','   return names.filter(n=>!Game.rooms[n]).sort((a,b)=>score(a)-score(b))[0]',`   const options=names.filter(n=>!Game.rooms[n]).sort((a,b)=>score(a)-score(b))
   return require('atlas').scout(options[0],options,neighbors,book,others,now)`)
  }
  if(invest)for(const key of ['u18remote','he_u18remote']){
    const old=" const offer=choose(bids.filter(b=>require('siege').keep(b,rooms,now)),credits+Math.max(retry?cap:0,1000-(state.projectCost||0)))"
    patch(key,old,` const offer=require('atlas').pick(choose,bids.filter(b=>require('siege').keep(b,rooms,now)),
   credits+Math.max(retry?cap:0,1000-(state.projectCost||0)),rooms,now,
   recall||!ready||j.due||j.floor||j.hold||j.coverBid)`)
    patch(key,'lease:next.lease,bundle:','atlas:next.atlas,alt:next.alt,lease:next.lease,bundle:')
    patch(key,' i.paid+=a.cost'," require('atlas').receipt(a)\n i.paid+=a.cost")
  }
  return m
}
let templates
function roster(){
  if(templates)return templates
  const {Horizon}=require('./lease.cjs').roster()
  const {m:base,from}=Horizon
  templates={Horizon}
  for(const v of versions.slice(1)){
    const m=apply(base,v!=='Market',v!=='Survey')
    const id=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,'*')])))
    templates[v]={m,id,from}
  }
  return templates
}
function build(seed,rotation){
  const {r,job}=require('./pool.cjs').build(seed,rotation,[...versions],roster())
  r.league.variant='Atlas'
  job.id=['Atlas',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(){
  const jobs=seeds.flatMap(seed=>[0,1,2,3].map(rot=>build(seed,rot).job))
  for(const j of jobs){
    assert.equal(j.ticks,20000)
    assert.equal(j.terrain,jobs.find(k=>k.seed===j.seed).terrain)
    assert.deepEqual(j.normalized,jobs[0].normalized)
    assert.equal(j.normalized[0],require('./crown-lock.json')[0].normalized[2])
  }
  for(const seed of seeds)for(let k=0;k<4;k++)
    assert.deepEqual(jobs.filter(j=>j.seed===seed).map(j=>j.roles[k]).sort(),[0,1,2,3])
  return jobs
}
// All-stage records, computed offline after the match. Use actual world
// adjacency here, never send the homes or opponent ledger into player code.
function costs(d,i){
  const {exits}=require('./fronts.cjs')
  const rings=d.players.map(p=>exits(d.rooms[p.room]))
  const origin=rings[i]
  const solo=origin.filter(key=>!rings.some((ring,k)=>k!==i&&ring.includes(key)))
  const end=d.frames.at(-1).scores[i]
  const secured=solo.reduce((sum,key)=>sum+(end.rooms[key]||0),0)
  return {soloRooms:solo,secured,other:end.remoteHarvest-secured}
}
function summarize(rows){
  assert.equal(rows.length,32)
  const maps=seeds.map(seed=>{
    const table=versions.map(version=>{
      const seats=rows.filter(r=>r.seed===seed&&r.version===version)
      assert.deepEqual(seats.map(r=>r.seat).sort(),[0,1,2,3])
      const avg=k=>seats.reduce((s,r)=>s+r[k],0)/4
      const sum=k=>seats.reduce((s,r)=>s+(r.atlasAudit[k]||0),0)
      return {version,growth:avg('growth'),weakest:Math.min(...seats.map(r=>r.growth)),
        tail:avg('tail'),floor:Math.min(...seats.map(r=>r.tail)),delivery:avg('delivered'),
        secured:avg('secured'),other:avg('other'),upgrades:avg('upgrades'),lost:-avg('survival'),
        redirect:sum('redirect'),paid:sum('paid'),solo:sum('solo'),changed:sum('changed'),cost:sum('cost')}
    })
    const [base,scout,market,both]=table
    const effects={}
    for(const k of ['growth','tail','delivery','secured','other'])effects[k]={
      scout:(scout[k]-base[k]+both[k]-market[k])/2,
      market:(market[k]-base[k]+both[k]-scout[k])/2,
      interaction:both[k]-market[k]-scout[k]+base[k]}
    const passes=table.slice(1).filter(r=>(r===market||r.redirect>0)&&(r===scout||r.paid>0)&&
      r.growth>base.growth&&r.tail>base.tail&&r.weakest>=base.weakest&&r.floor>=base.floor&&r.lost<=base.lost)
      .map(r=>r.version)
    return {seed,table,effects,passes}
  })
  const repeat=versions.slice(1).filter(v=>maps.every(m=>m.passes.includes(v)))
  return {maps,repeat,rows}
}
if(require.main===module)require('./pool.cjs').saveOnce('atlas-lock.json',plan())
module.exports={apply,build,plan,costs,roster,summarize}
