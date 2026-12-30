'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {hash}=require('../four/map.cjs')
const pool=require('./pool.cjs'),dividend=require('./dividend.cjs')
const original=require('./dividend-lock.json')
let active
function roster(){
  if(active)return active
  const {C,Corsair,Eight,Dividend}=dividend.finalists()
  const {from}=Corsair
  const m={...Corsair.m,relief:fs.readFileSync(require.resolve('./relief-policy.js'),'utf8').replaceAll('\r\n','\n')}
  const patch=(key,a,b)=>{
    assert.equal(m[key].split(a).length,2)
    m[key]=m[key].replace(a,()=>b)
  }
  const marker=" require('block')(sp,homes,places,s,own)"
  patch('iCampaign',marker," require('relief').protect(sp,own,s.j,before)\n"+marker)
  patch('jControl',"  if(!j.floor||!crew.some",`  if(j.relief)return require('relief').request(crew,j)
  if(!j.floor||!crew.some`)
  const id=hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,'*')])))
  return active={C,Relief:{from,m,id},Eight,Dividend}
}
function build(seed,rotation){
  const g=roster()
  const {r,job}=pool.build(seed,rotation,Object.keys(g),g)
  r.league.variant='Relief'
  job.id=['Relief',seed,rotation,job.ticks].join('-')
  return {r,job}
}
function plan(){
  return original.map(ref=>{
    const {job}=build(ref.seed,ref.rotation)
    for(const k of ['roles','ticks','terrain','seed','rotation'])assert.deepEqual(job[k],ref[k])
    assert.notEqual(job.normalized[1],ref.normalized[1])
    for(const k of [0,2,3]){
      assert.equal(job.normalized[k],ref.normalized[k])
      assert.equal(job.versions[k],ref.versions[k])
    }
    return job
  })
}
function stats(d,i){
  const end=d.frames.at(-1),start=d.frames[160]
  let streak=0,longest=0
  for(const [n,f]of d.frames.entries()){
    if(n<1||f.scores[i].rcl<3)continue
    streak=f.scores[i].upgrades===d.frames[n-1].scores[i].upgrades?streak+50:0
    longest=Math.max(streak,longest)
  }
  const army=f=>f.account.sides[i].raidCost+f.account.sides[i].escortCost
  const log=end.switchI.league[i].relief||{}
  return {longest,post8:end.scores[i].upgrades-start.scores[i].upgrades,army8:army(end)-army(start),
    spend8:end.cost[i].spawn-start.cost[i].spawn,trigger:log.first??null,held:log.ticks||0,starts:log.starts||0}
}
function costs(d,i){
  const current={...stats(d,i),...require('./wing.cjs').costs(d,i)}
  if(d.players[i].version!=='Relief')return current
  const ref=original.find(j=>j.seed===d.seed&&j.rotation===d.rotation)
  const old=require('../engine/score.cjs').read(path.join(__dirname,'results',ref.id+'.json.gz'))
  require('../four/publish.cjs').validate(ref,old,true)
  assert.equal(i,ref.roles[1])
  const base={...stats(old,i),...require('./fitness.cjs').score(old,i)}
  const divergence=d.frames.find((f,n)=>{
    const ref=old.frames[n]
    return f.scores.some((s,k)=>s.upgrades!==ref.scores[k].upgrades||
      s.remoteHarvest!==ref.scores[k].remoteHarvest||f.flow[k].delivered!==ref.flow[k].delivered||
      f.cost[k].spawn!==ref.cost[k].spawn)
  })?.tick??null
  return {...current,home:d.rooms[d.players[i].room],base,divergence}
}
function summarize(rows){
  const versions=Object.keys(roster()),seeds=[...new Set(original.map(j=>j.seed))]
  const out=require('./masters.cjs').summarize(rows,versions,seeds)
  const comparison=rows.filter(r=>r.version==='Relief')
  assert.equal(comparison.length,8)
  const failed=comparison.find(r=>r.seed===721767551&&r.rotation===3)
  assert(failed.base.post8===0&&failed.home==='W2N2')
  const rescued=failed.held>0&&failed.starts>0&&failed.post8>0&&failed.longest<failed.base.longest&&
    failed.growth>failed.base.growth&&failed.tail>failed.base.tail
  return {...out,rescued}
}
if(require.main===module)pool.saveOnce('relief-lock.json',plan())
module.exports={build,roster,plan,stats,costs,summarize}
