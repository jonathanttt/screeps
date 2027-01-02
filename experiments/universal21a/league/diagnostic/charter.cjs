'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
function replace(text,key,value){
  assert.equal(text.split(key).length,2,key)
  return text.replace(key,()=>value)
}
function patch(base){
  const m={...base,charter:fs.readFileSync(require.resolve('./charter-policy.js'),'utf8').replaceAll('\r\n','\n')}
  assert(!base.charter)
  for(const k of ['u18remote','he_u18remote']){
    const at='  if(info.reserved)ctl.held[name]=now'
    m[k]=replace(m[k],at,`  if(ready&&!recall&&reach&&room&&cap>=650&&policy==='open'&&!sp.spawning&&
     !j.floor&&!j.coverBid&&!j.hold&&!j.due&&healthy('c')>=2&&healthy('u')&&j.work>=8&&
     sp.room.energyAvailable>=350&&state.delivered>state.reinvest){
    const count=bids.length
    require('charter').offer({room,info,name,team,now,all,power,guard,bids,
      stats:s,capacity:cap,credits:state.delivered-state.reinvest})
    if(bids.length>count)s.charterBids=(s.charterBids||0)+1
  }
`+at)
    const before=" if(offer?.reason==='advance'){"
    m[k]=replace(m[k],before," if(offer?.charter)s.charterSelected=offer.room\n"+before)
    const tag=" if(next.relay)memory.relay=next.relay"
    m[k]=replace(m[k],tag,tag+"\n if(next.charter)memory.charter=next.charter")
    new Function('module','require',m[k])
  }
  new Function('module','require',m.charter)
  return m
}
// Track the treatment seat, independent of the league's legacy first-player
// display fields. Count reservation intents only after confirmed game events.
function observer(job){
  const seat=job.seat,live=new Map(),info={seat,checked:0,bids:0,selected:0,actions:0,missions:[]}
  return ({all,mem,owner,logs,tick,C,result})=>{
    const m=mem[seat],status=m.v13eStatus?.remote
    if(status?.tick===tick){
      info.checked+=status.charterChecked||0
      info.bids+=status.charterBids||0
      if(status.charterSelected)info.selected++
    }
    for(const raw of logs)for(const e of JSON.parse(raw||'[]')){
      if(e.event!==C.EVENT_RESERVE_CONTROLLER)continue
      const mission=live.get(String(e.objectId))
      if(mission){
        mission.first??=tick
        mission.last=tick
        mission.actions++
        info.actions++
      }
    }
    for(const c of all){
      if(c.type!=='creep'||owner(c)!==seat)continue
      const x=m.creeps?.[c.name]
      if(!x?.charter||x.role!=='rv')continue
      const key=String(c._id)
      if(!live.has(key)){
        assert(c.spawning)
        const mission={tick,target:x.target,first:null,last:null,actions:0}
        live.set(key,mission)
        info.missions.push(mission)
      }
    }
    if(tick===1||tick%500===0||tick===result.limit){
      const {missions,...progress}=info
      console.log('charter',tick,JSON.stringify({...progress,orders:missions.length}))
      if(tick===result.limit)result.charter=info
    }
  }
}
function lock(){
  const jobs=require('./pursuit.cjs').plan('Charter')
  const base=require('./pursuit-Tempo-lock.json')
  for(const j of jobs)require('./greed-report.cjs').paired(base.find(k=>k.index===j.index),j)
  require('./pool.cjs').saveOnce('pursuit-Charter-lock.json',jobs)
  return jobs.map(j=>j.index)
}
function tasks(indices){
  const {file}=require('./pursuit.cjs')
  const jobs=require('./pursuit-Charter-lock.json')
  assert(indices.length&&new Set(indices).size===indices.length)
  return indices.map(i=>{
    const j=jobs.find(j=>j.index===i)
    assert(j)
    return {key:j.id,script:'pursuit.cjs',args:['run',i,'Charter'],done:file(j.id)}
  })
}
module.exports={patch,observer,lock,tasks}
if(require.main===module){
  const [cmd,offset,...indices]=process.argv.slice(2)
  if(cmd==='lock')console.log(lock())
  else if(cmd==='queue')require('./fork-queue.cjs').queue(tasks(indices.map(Number)),1,+offset).catch(e=>{console.error(e);process.exitCode=1})
}
