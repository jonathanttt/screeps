'use strict'
// League only. Rival controller readings come from own sight in both arms.
const fs=require('node:fs'),assert=require('node:assert/strict')
function patch(old,variant){
  const m={...old}
  for(const [key,file] of [['beacon','beacon-policy'],['signalMap','beacon-live']])
    m[key]=fs.readFileSync(require.resolve('./'+file+'.js'),'utf8').replaceAll('\r\n','\n')
  function replace(k,from,to){
    assert.equal(m[k].split(from).length,2,from)
    m[k]=m[k].replace(from,()=>to)
  }
  replace('press','    a.guards=guards;a.protected=false',`    a.guards=guards;a.protected=false
    a.carrier=require('signalMap').carrier(enemies)`)
  replace('press','  scout(book,now)',`  const beacon=require('signalMap').observe()
  scout(book,now)`)
  replace('press','  const target=pick(book,now,new Set(units.map(c=>c.memory.target)),n=>Game.map.getRoomLinearDistance(sp.room.name,n))',`  const assigned=new Set(units.map(c=>c.memory.target))
  const {old,target}=require('signalMap').choose(book,beacon,
    entries=>pick(entries,now,assigned,n=>Game.map.getRoomLinearDistance(sp.room.name,n)))`)
  replace('press','  a.spent+=200',`  a.spent+=200
  beacon.order={name,old,target,predicted:beacon.intel[beacon.first]?.name||null,
    at:now,carrier:!!beacon.first&&book[target].carrier===beacon.first}`)
  if(variant==='Circuit'){
    const anchor=' for(const c of scouts){\n   if(c.spawning)continue'
    replace('block',anchor,anchor+"\n   if(require('signalMap').patrol(c,scouts,now,home))continue")
  }else assert.equal(variant,'Beacon')
  for(const k of ['press','block','beacon','signalMap'])new Function('module','require',m[k])
  return m
}
function observer(job,r){
  const seat=job.seat,users=new Map(),raiders=new Map(),summary={missions:[],unknown:0}
  const seats=r.players.map(p=>r.world.rooms[p.room])
  return ({tick,owner,all,logs,C,mem,result})=>{
    const a=mem[seat]?.beacon
    for(const o of all)if(o.type==='creep'){
      const id=String(o._id)
      users.set(id,owner(o))
      if(owner(o)!==seat||!o.spawning||raiders.has(id)||!mem[seat].creeps?.[o.name]?.press)continue
      const order=a?.order
      assert(order&&order.name===o.name)
      const predicted=seats.indexOf(order.predicted)
      assert(predicted!==seat&&(!order.predicted||predicted!==-1))
      const mission={tick,predicted,old:order.old,target:order.target,carrier:order.carrier,
        damage:[0,0,0,0],first:null}
      summary.missions.push(mission)
      raiders.set(id,mission)
    }
    for(const raw of logs)for(const e of JSON.parse(raw||'[]')){
      if(e.event!==C.EVENT_ATTACK)continue
      const mission=raiders.get(String(e.objectId))
      if(!mission)continue
      const index=users.get(String(e.data.targetId))
      if(!(index>=0)){summary.unknown+=e.data.damage;continue}
      mission.damage[index]+=e.data.damage
      mission.first??=tick
    }
    if(tick%1000===0){
      const n=summary.missions.filter(q=>q.old!==q.target).length
      console.log('beacon',tick,summary.missions.length,n,a?.sent||0,a?.visits||0)
    }
    if(tick===job.ticks)result.beacon={...summary,sent:a?.sent||0,seen:a?.visits||0,closed:a?.closed||0}
  }
}
function lock(){
  const jobs=[]
  for(const v of ['Beacon','Circuit']){
    const list=[1,4].map(i=>require('./pursuit.cjs').build(i,v).job)
    for(const j of list)require('./greed-report.cjs').paired(require('./pursuit-Dry-lock.json').find(g=>g.index===j.index),j)
    assert.equal(new Set(list.map(j=>j.normalized[3])).size,1)
    require('./pool.cjs').saveOnce('pursuit-'+v+'-lock.json',list)
    jobs.push(...list)
  }
  return jobs
}
module.exports={patch,observer,lock}
if(require.main===module){
  const jobs=lock()
  if(process.argv[2]==='race')require('./fork-queue.cjs').queue(jobs.map(j=>({key:j.id,script:'pursuit.cjs',
    args:['run',j.index,j.variant],done:require('./pursuit.cjs').file(j.id)})),4).catch(e=>{console.error(e);process.exitCode=1})
  else console.table(jobs.map(j=>[j.variant,j.index,j.hashes[j.seat].slice(0,10)]))
}
