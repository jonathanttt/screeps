'use strict'
// Short paired tests start from an unmodified Charter world, without
// substituting observers for any of the three live opponents.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {queue}=require('./fork-queue.cjs'),{resume}=require('./convert-world.cjs')
const {tracker,balance}=require('./room-cash.cjs'),trace=require('./home-trace.cjs')
const {meter}=require('./fork-run.cjs'),{hash}=require('../four/map.cjs')
const {arms,extra,build}=require('./yield-build.cjs')
const horizon=1500
function file(index,slot,arm){
  assert([3,4,7].includes(index)&&[8000,14000].includes(slot)&&(arms.includes(arm)||extra.includes(arm)))
  return path.join(__dirname,'scratch','charter','seat'+index,slot+'-'+arm+'.json')
}
function tasks(index,slot,names=arms){
  return names.map(arm=>({script:'yield-run.cjs',args:['run',index,slot,arm],
    key:'yield-'+index+'-'+slot+'-'+arm,done:file(index,slot,arm)}))
}
function monitor(){
  // The fast snapshot retains part type only. Count nominal body parts,
  // not live effective WORK. Actual upgrades come from engine events.
  const m={nominal:true,work:0,ready:0,dry:0,carry:0,busy:0,orders:0,haul:0,sink:0}
  return {m,step(all,mem,owner,seat,home,ctrl,tick){
    for(const o of all){
      if(o.room!==home||owner(o)!==seat)continue
      if(o.type==='spawn'&&o.spawning)m.busy++
      if(o.type!=='creep'||o.spawning)continue
      const role=mem.creeps[o.name]?.role
      if(role==='c')m.carry+=o.body.filter(b=>b.type==='carry'&&b.hits!==0).length
      if(!['u','w'].includes(role))continue
      const w=o.body.filter(b=>b.type==='work'&&b.hits!==0).length
      m.work+=w
      if(Math.max(Math.abs(o.x-ctrl[0]),Math.abs(o.y-ctrl[1]))<=3){
        m.ready+=w
        if(!o.store?.energy)m.dry+=w
      }
    }
    const bid=mem.yieldBid
    if(mem.yieldState?.paid===tick){
      const born=all.filter(o=>o.type==='creep'&&o.spawning&&owner(o)===seat&&o.name.endsWith('-'+tick))
      const actual=born.find(o=>mem.creeps[o.name]?.yieldJob)
      if(actual&&bid?.tick===tick){
        const key=mem.creeps[actual.name].role
        assert.equal(key,bid.haul?'c':'u')
        m[key]=(m[key]||0)+1
      }else{
        // A successful request alone is not proof of a corresponding birth.
        m.unconfirmed=(m.unconfirmed||0)+1
        console.log('unconfirmed',tick,bid,born.map(o=>[o.name,mem.creeps[o.name]?.role]))
      }
    }
    if(bid?.tick===tick){
      m.orders++
      if(bid.haul)m.haul++
      if(bid.sink)m.sink++
    }
  }}
}
async function run(index,slot,arm,port){
  const dest=file(index,slot,arm)
  if(fs.existsSync(dest))return
  const roles=new Map()
  let player
  const res=await resume({variant:'Charter',tag:'seat'+index,slot,horizon,port,trace:{...trace,attach:(...args)=>trace.attach(...args,true)}},
    async({startMatch,read,C,record,db,user,meta,rooms,players,owner,world})=>{
      player=user
      const {seat,digest,seed,engine}=meta
      const modules=build(record.modules,arm)
      const i=players[seat].room,home=rooms[i],ctrl=world.controllers[i]
      if(modules!==record.modules)await db['users.code'].update({user},{$set:{modules}})
      const result={index,slot,horizon,arm,seat,digest,seed,engine,code:hash(modules),home,
        versions:players.map(p=>p.version),frames:[]}
      const score=meter(rooms,players,owner,C),cash=tracker(rooms,players,owner),probe=monitor()
      await startMatch()
      for(let t=0;t<=horizon;t++){
        const {all,logs,mem}=await read(t)
        for(const c of all)if(c.type==='creep'&&owner(c)===seat&&!roles.has(c.name)){
          const role=mem[seat].creeps[c.name]?.role
          if(role)roles.set(c.name,role)
        }
        const f=score(t,all,logs,mem,seat),s=cash(t,all,mem)
        if(t)probe.step(all,mem[seat],owner,seat,home,ctrl,slot+t)
        if(t%50)continue
        result.frames.push({t,stats:f.stats})
        if(t%500===0)console.log(index,arm,t,f.stats[seat].upgrades,probe.m)
        if(t===horizon)Object.assign(result,{stock:s,orders:f.orders,probe:probe.m})
      }
      return result
    })
  const site=res.trace.find(x=>x.name===res.home)
  const list=site.reload||[]
  assert.equal(list.reduce((s,a)=>s+a[3],0),site.picks.ctrl)
  const trucks=list.filter(([,n,id])=>id===String(player)&&roles.get(n)==='c')
  res.reload={events:trucks.length,total:trucks.reduce((s,a)=>s+a[3],0),units:new Set(trucks.map(x=>x[1])).size,all:site.picks.ctrl}
  console.log('reload',res.reload)
  const rows=balance(res)
  console.log('balance',rows.map(s=>s.residual),rows[res.seat])
  fs.writeFileSync(dest+'.tmp',JSON.stringify(res)+'\n',{flag:'wx'})
  fs.renameSync(dest+'.tmp',dest)
}
if(require.main===module){
  const [cmd,i,t,a,...rest]=process.argv.slice(2)
  const step=cmd==='queue'?queue(tasks(+i,+t,rest.length?rest:arms),1,+a):run(+i,+t,a,+rest[0])
  step.then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
}
module.exports={file,tasks,run,horizon,monitor}
