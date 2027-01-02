'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {resume}=require('./convert-world.cjs')
const {file}=require('./convert-run.cjs')
const {build}=require('./skim-build.cjs')
const {meter}=require('./fork-run.cjs')
const {hash}=require('../four/map.cjs')
const trace=require('./home-trace.cjs'),{tracker,balance}=require('./room-cash.cjs')
const horizon=1500,slot=10000
async function run(index,arm,port){
  assert([5,7].includes(index))
  const dest=file(index,slot,arm)
  if(fs.existsSync(dest))return
  const orders=new Set()
  const route=require('./route-build.cjs').routes.includes(arm)
  const home=route?require('./pursuit-Long-lock.json').find(o=>o.index===index).home:null
  const observer=route?require('./trip-trace.cjs').create(home):trace
  let trips
  const result=await resume({tag:'seat'+index,slot,horizon,port,trace:observer},async({startMatch,read,C,record,db,user,meta,rooms,players,owner,world})=>{
    const {seat,digest,seed,engine}=meta
    const modules=route?require('./route-build.cjs').build(record.modules,arm):build(record.modules,arm)
    if(route){
      const i=players[seat].room
      assert.equal(rooms[i],home)
      trips=require('./trip-meter.cjs').sample(home,seat,owner,world.coords[i],world.controllers[i])
    }
    await db['users.code'].update({user},{$set:{modules}})
    const res={index,slot,horizon,arm,seat,digest,seed,engine,code:hash(modules),home:rooms[players[seat].room],
      versions:players.map((p,i)=>i===seat?arm:p.version),frames:[]}
    const score=meter(rooms,players,owner,C),cash=tracker(rooms,players,owner)
    await startMatch()
    for(let t=0;t<=horizon;t++){
      const {all,logs,mem}=await read(t)
      const f=score(t,all,logs,mem,seat),s=cash(t,all,mem)
      if(trips)trips.step(t,all,mem)
      if(arm==='Skim')for(const [name,c] of Object.entries(mem[seat].creeps))
        if(c.skim?.tick===slot+t)orders.add((slot+t)+'/'+name)
      if(t%50===0){
        const {skim,bulkBid}=mem[seat]
        res.frames.push({t,stats:f.stats})
        if(!t)res.initial=require('./fork-collect.cjs').hash(JSON.stringify([f.stats,all.filter(c=>c.type==='creep').map(c=>
          [owner(c),c.name,c.room,c.x,c.y,c.hits,c.store?.energy||0,c.ageTime,!!c.spawning]).sort()]))
        if(t===horizon&&trips)res.declines=mem[seat].routePass?.declines||0
        if(t===horizon)Object.assign(res,{stock:s,orders:f.orders,skim:skim||null,bulk:bulkBid||null})
        if(t%500===0)console.log(arm,index,t,f.stats[seat].upgrades,skim?.opportunities||0,s[seat].batched)
      }
    }
    return res
  })
  const actions=result.trace.find(r=>r.name===result.home).actions.filter(([t,n])=>orders.has(t+'/'+n))
  assert.equal(orders.size,result.skim?.ordered||0)
  result.extra={orders:orders.size,count:actions.length,energy:actions.reduce((n,r)=>n+r[2],0)}
  assert(result.extra.count<=orders.size)
  if(trips){
    const h=result.trace.find(s=>s.name===home)
    result.trips=trips.finish(h.moves)
    delete h.moves
  }
  const rows=balance(result)
  console.log('energy reconciliation',rows.map(s=>[s.version,s.residual]))
  fs.writeFileSync(dest+'.tmp',JSON.stringify(result)+'\n',{flag:'wx'})
  fs.renameSync(dest+'.tmp',dest)
}
if(require.main===module)run(+process.argv[2],process.argv[3],+process.argv[4])
 .then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
module.exports={slot,horizon,run}
