'use strict'
// A diagnostic fork uses the same pre-action pool, processor intents and
// settled purchases. Never count a returned OK or an accepted bid as a birth.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {resume}=require('./convert-world.cjs'),{meter}=require('./fork-run.cjs')
const {tracker,balance}=require('./room-cash.cjs'),{hash}=require('../four/map.cjs')
const {observe}=require('./clock-trace.cjs'),{queue}=require('./fork-queue.cjs')
const {build,names}=require('./clock-build.cjs')
function file(i,slot,arm,h){
  assert([3,4,7].includes(i)&&[8000,14000].includes(slot)&&names.includes(arm))
  assert(h%50===0&&h>0&&h<=1500)
  return path.join(__dirname,'scratch','charter','seat'+i,[slot,'clock',arm,h].join('-')+'.json')
}
function tasks(specs){
  return specs.map(([i,arm,h,slot=8000])=>({script:'clock-run.cjs',key:['clock',i,slot,arm,h].join('-'),
    args:['run',i,slot,arm,h],done:file(i,slot,arm,h)}))
}
function sample(mem,slot,t){
  const v=mem.v13eStatus,j=mem.v21i.j,st=mem.v13e,remote=v.remote
  assert.equal(v.tick,slot+t)
  const m=v.decision.metrics
  return {t,phase:mem.v21h.phase,energy:v.energy,cap:v.capacity,mode:v.decision.mode,net:m.net,
    policy:v.decision.remote,ready:remote?.ready,offer:remote?.choice?.reason,
    reserve:j.reserve,reason:j.reason,due:j.due,hold:j.hold||false,floor:j.floor,
    held:st.infra?.heldAt===slot+t,spend:st.lastSpawn===slot+t,builder:st.infra?.paid===slot+t,plan:v.homeBudget,
    bid:mem.v21i.cash?.bid,roles:remote?.roles?.rc,trace:mem.turnClock?.tick===slot+t?mem.turnClock:undefined}
}
function settle(out,C){
  const home=out.trace.find(s=>s.name===out.home)
  assert.equal(out.timeline.length,out.horizon)
  const orders=new Map(out.orders.map(o=>[o.t,o]))
  assert.equal(orders.size,out.orders.length)
  let count=0
  for(const row of out.timeline){
    const {t,events}=home.money[row.t-1]
    assert.equal(t,row.t+out.slot)
    const accepted=orders.get(row.t)
    const bids=events.filter(e=>e.kind==='spawn')
    assert(bids.length<=1)
    const attempt=bids[0]
    if(attempt){
      const price=attempt.body.reduce((n,p)=>n+C.BODYPART_COST[p],0)
      assert(Number.isFinite(price))
      const role=out.roles[attempt.name]||'?'
      row.intent={role,price,available:attempt.available,paid:attempt.available-attempt.after,
        accepted:attempt.accepted,busy:attempt.busy,limited:attempt.limited}
      if(accepted){
        assert.equal(price,accepted.price)
        assert.equal(row.intent.paid,price)
        assert.equal(role,accepted.role)
        count++
      }
    }
    assert.equal(!!attempt?.accepted,!!accepted)
    const movement=events.filter(e=>e.kind!=='spawn')
    row.flow=movement.map(e=>[out.roles[e.name]||'?',e.amount])
    row.prefix=events.slice(0,attempt?events.indexOf(attempt):events.length).reduce((n,e)=>n+e.amount,0)
    if(attempt)assert.equal(row.energy+row.prefix,attempt.available)
    row.born=accepted?.role||null
  }
  assert.equal(count,out.orders.length)
  delete out.roles
  delete home.money
  out.balance=balance(out)[out.seat]
  return out
}
async function run(index,slot,arm,horizon,port){
  const dest=file(index,slot,arm,horizon)
  if(fs.existsSync(dest))return
  const job=require('./pursuit-Charter-lock.json').find(x=>x.index===index)
  let constants
  const raw=await resume({variant:'Charter',tag:'seat'+index,slot,horizon,port,trace:observe(job.home)},
    async({startMatch,read,C,record,db,user,meta,rooms,players,owner})=>{
      constants=C
      const {seat,digest,seed,engine}=meta,home=rooms[players[seat].room]
      assert.equal(job.home,home)
      const modules=build(record.modules,arm)
      if(modules!==record.modules)await db['users.code'].update({user},{$set:{modules}})
      const score=meter(rooms,players,owner,C),cash=tracker(rooms,players,owner)
      const out={index,slot,horizon,arm,seat,digest,seed,engine,code:hash(modules),home,
        versions:players.map(p=>p.version),frames:[],timeline:[],roles:Object.create(null)}
      await startMatch()
      for(let t=0;t<=horizon;t++){
        const {all,logs,mem}=await read(t)
        const f=score(t,all,logs,mem,seat),s=cash(t,all,mem)
        for(const [name,m] of Object.entries(mem[seat].creeps))if(m?.role)out.roles[name]??=m.role
        if(t)out.timeline.push(sample(mem[seat],slot,t))
        if(t%50)continue
        out.frames.push({t,stats:f.stats})
        if(t%250===0)console.log(index,arm,t,f.stats[seat].upgrades)
        if(t===horizon)Object.assign(out,{stock:s,orders:f.orders})
      }
      return out
    })
  const result=settle(raw,constants)
  console.log('unfilled',result.timeline.filter(x=>x.intent&&!x.born).length,'residual',result.balance.residual)
  fs.writeFileSync(dest+'.tmp',JSON.stringify(result)+'\n',{flag:'wx'})
  fs.renameSync(dest+'.tmp',dest)
}
const audits=[[7,'Base',200],[7,'Dry',850],[4,'Sink',500]]
if(require.main===module){
  const [cmd,i,t,a,h,p]=process.argv.slice(2)
  const task=cmd==='audit'?queue(tasks(audits),1,+i):run(+i,+t,a,+h,+p)
  task.then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
}
module.exports={run,settle,sample,tasks,file,audits}
