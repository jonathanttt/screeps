'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {base,hash,eligible}=require('./fork-collect.cjs'),{patch,output,arms}=require('./fork-plan.cjs')
const engine=require('../../../economy/tri/engine.cjs')
function verify(source,restored,keys){
  const collection=(d,n)=>d.collections.find(c=>c.name===n).data
  for(const name of ['users','users.code','rooms','rooms.objects','rooms.terrain']){
    const clean=d=>collection(d,name).map(({meta,$loki,...r})=>r)
    assert.equal(hash(JSON.stringify(clean(source))),hash(JSON.stringify(clean(restored))),name)
  }
  const env=d=>collection(d,'env')[0].data
  for(const k of ['gameTime',...keys])assert.equal(hash(String(env(source)[k])),hash(String(env(restored)[k])),k)
}
function meter(rooms,players,owner,C){
  const flow=require('../../d/flow.cjs').create(rooms,players,owner,C)
  const cost=require('../../e/cost.cjs').create(rooms,players,owner,C)
  const ledger=require('../../g/ledger.cjs').create(rooms,players,owner,C)
  const born=new Set(),orders=[],sides=players.map(()=>({local:0,remote:0,upgrades:0,army:0}))
  let previous=new Map(),first
  return function step(t,all,logs,mem,seat){
    if(!t)logs=rooms.map(()=>null)
    flow.step(t+1,all,logs)
    cost.step(t+1,all,logs,mem)
    ledger.step(t+1,all,logs,mem)
    const active=new Map()
    for(const c of all){
      if(c.type!=='creep')continue
      const i=owner(c)
      if(i<0)continue
      active.set(c._id,i)
      if(!c.spawning||born.has(c._id))continue
      born.add(c._id)
      if(!t)continue
      const info=mem[i].creeps?.[c.name]
      const price=c.body.reduce((n,b)=>n+C.BODYPART_COST[b.type],0)
      const military=c.body.some(b=>[C.ATTACK,C.RANGED_ATTACK,C.HEAL].includes(b.type))
      if(military)sides[i].army+=price
      if(i===seat)orders.push({t,role:info?.role||'?',price,military,advance:!!info?.advance,line:info?.line})
    }
    for(const [j,raw]of logs.entries()){
      if(!raw||raw==='[]')continue
      for(const {objectId,event,data}of JSON.parse(raw)){
        const i=previous.get(objectId)
        if(i==null)continue
        if(event===C.EVENT_HARVEST)sides[i][players[i].room===j?'local':'remote']+=data.amount
        if(event===C.EVENT_UPGRADE_CONTROLLER)sides[i].upgrades+=data.amount
      }
    }
    previous=active
    if(t%50!==0&&t>120)return
    const cash=ledger.snapshot(),expenses=cost.snapshot(),trips=flow.snapshot()
    first??=expenses
    const stats=sides.map((s,i)=>{
      const a=cash[i],p=expenses[i]
      const spawn=p.spawn-first[i].spawn,truck=p.remoteCars-first[i].remoteCars,delivered=trips[i].delivered
      const other=p.build+p.repair+p.tower
      return {...s,spawn,truck,other,delivered,liquid:a.liquid,lost:a.lostCost,
        net:s.local+delivered-spawn-other}
    })
    assert.equal(orders.reduce((n,r)=>n+r.price,0),stats[seat].spawn)
    return {t,stats,orders}
  }
}
async function run(tag,slot,arm,horizon,port){
  assert(process.execArgv.includes('--no-node-snapshot'))
  assert(/^(probe|source[0-7])$/.test(tag)&&[0,1,2].includes(slot)&&arms.includes(arm))
  assert(port>=39000&&port<=41000&&horizon%50===0&&horizon<=1500)
  const file=path.join(base,tag,slot+'.json')
  const meta=JSON.parse(fs.readFileSync(path.join(base,tag,slot+'.meta.json')))
  const {seed,rotation,seat,keys,tick,digest}=meta
  const dest=output([tag,slot,arm].join('-'))
  const probe=tag==='probe'||horizon===50
  if(!probe)assert(!fs.existsSync(dest))
  const source=fs.readFileSync(file)
  assert.equal(hash(source),digest)
  assert.equal(meta.engine,require('@screeps/engine/package.json').version)
  const {r:{world:{rooms},players},job}=require('./harbor.cjs').build(seed,rotation)
  assert.equal(job.roles[3],seat)
  const {ScreepsServer}=require('screeps-server-mockup')
  const work=fs.mkdtempSync(path.join(base,'branch-'))
  process.env.STORAGE_HOST='127.0.0.1'
  const server=new ScreepsServer({port,path:work,logdir:path.join(work,'logs'),modfile:path.join(work,'mods.json')})
  const start=server.startProcess.bind(server)
  let failed
  function fail(e){console.error(e.stack||e);server.stop();process.exit(1)}
  server.on('error',fail)
  const runner=path.join(work,'runner.json'),mod=path.join(work,'shard.cjs')
  fs.writeFileSync(mod,`module.exports=config=>{if(config.engine)config.engine.on('playerSandbox',s=>s.run("Game.shard.name='shard3';"))}`)
  fs.writeFileSync(runner,JSON.stringify({mods:[mod],bots:{}}))
  server.leagueCache=true
  engine.accelerated(server,(name,library,env)=>{
    if(name==='storage'){
      assert.equal(env.DB_PATH,path.join(work,'db.json'))
      fs.writeFileSync(env.DB_PATH,source)
    }
    return start(name,library,name==='engine_runner'?{...env,MODFILE:runner}:env)
  },1)
  const timeout=setTimeout(()=>fail(Error('fork timeout')),900000)
  try{
    const {C,db,env,pubsub}=await server.world.load()
    await env.hget('TRIAD_BOUNDARY_v1','boundary-1.json')
    verify(JSON.parse(source),JSON.parse(fs.readFileSync(path.join(work,'boundary-1.json'))),keys)
    assert.equal(+await server.world.gameTime,tick+1)
    const ids=keys.map(k=>k.slice(env.keys.MEMORY.length)),owner=o=>ids.indexOf(String(o.user))
    const user=ids[seat]
    const record=await db['users.code'].findOne({user})
    const modules=patch(record.modules,arm)
    await db['users.code'].update({user},{$set:{modules}})
    const player=JSON.parse(await env.get(keys[seat]))
    Object.assign(player,{forkMode:arm==='Repeat'?'Base':arm,forkUntil:tick+120,forkSample:{}})
    await env.set(keys[seat],JSON.stringify(player))
    for(const id of ids)await pubsub.subscribe('user:'+id+'/console',s=>{if(JSON.parse(s).error)failed=JSON.parse(s).error})
    const initialGcl=(await db.users.findOne({_id:user})).gcl
    const measure=meter(rooms,players,owner,C)
    const result={tag,slot,arm,seed,rotation,seat,digest,tick,horizon,code:hash(JSON.stringify(modules)),frames:[],trace:[],early:[]}
    await server.start()
    for(let t=0;t<=horizon;t++){
      if(t)await server.tick()
      if(failed)throw Error(failed)
      const [[all,logs],...mem]=await Promise.all([engine.snapshot(server.common.storage,rooms,t<=1),
        ...keys.map(k=>env.get(k).then(JSON.parse))])
      const f=measure(t,all,logs,mem,seat)
      if(t&&t<=120){
        const a=mem[seat].v13eStatus?.remote
        const b=a?.tick===tick+t?a.forkTest:null
        if(b&&eligible(b)&&!b.protected)result.trace.push({t,...b})
        if(t===1)assert.equal(mem[seat].forkMode,player.forkMode)
      }
      if(f){
        if(t<=120){
          // Exclude newly generated ids and estimator-only fields. Include every
          // player's position, health and cargo as well as economic totals.
          const units=all.filter(c=>c.type==='creep').map(c=>[owner(c),c.name,c.room,c.x,c.y,c.hits,c.store?.energy||0,c.ageTime,!!c.spawning]).sort()
          result.early.push(hash(JSON.stringify([f.stats,units])))
        }
        if(t%50===0){
          const roster={}
          for(const c of all)if(c.type==='creep'&&!c.spawning&&owner(c)===seat){
            const role=mem[seat].creeps?.[c.name]?.role||'?'
            roster[role]=(roster[role]||0)+1
          }
          result.frames.push({t,stats:f.stats,roster})
        }
        if(t===horizon){
          result.orders=f.orders
          result.sample=mem[seat].forkSample
          assert.equal(await db.users.findOne({_id:user}).then(r=>r.gcl)-initialGcl,f.stats[seat].upgrades)
          result.endTime=+await server.world.gameTime
          assert.equal(result.endTime,tick+t+1)
        }
      }
      if(t%500===0)console.log(tag,slot,arm,t,f.stats[seat].net,result.trace.length)
    }
    if(!probe){
      const tmp=dest+'.'+process.pid+'.tmp'
      fs.writeFileSync(tmp,JSON.stringify(result),{flag:'wx'})
      fs.linkSync(tmp,dest)
      fs.unlinkSync(tmp)
    }
    else console.log('probe',result.early[0],result.endTime,result.trace[0],result.orders.slice(0,2))
    clearTimeout(timeout)
    server.stop()
    process.exit(0)
  }catch(e){fail(e)}
}
if(require.main===module){
  const [, ,tag,slot,arm,horizon,port]=process.argv
  run(tag,+slot,arm,+horizon,+port).catch(e=>{console.error(e);process.exit(1)})
}
module.exports={verify,meter}
