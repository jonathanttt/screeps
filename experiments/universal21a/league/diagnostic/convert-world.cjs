'use strict'
// Restore a Long replay boundary. Keep the original fork-run.cjs
// frozen because its bytes are part of the first study's experiment lock.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const legacy=require('./conversion.cjs')
const {hash}=require('./fork-collect.cjs'),{verify}=require('./fork-run.cjs')
const engine=require('../../../economy/tri/engine.cjs')
async function resume({tag,slot,arm,horizon,port,trace,variant='Long'},execute){
  assert(['Guard','Long','Charter'].includes(variant))
  const guard=variant!=='Long'
  const {root,points}=guard?require('./guard.cjs'):legacy
  const base=variant==='Charter'?path.join(__dirname,'scratch','charter'):root
  assert(process.execArgv.includes('--no-node-snapshot'))
  assert((guard?/^seat[1347]$/:/^seat[57]$/).test(tag)&&points.includes(slot))
  assert(port>=39000&&port<=41000&&horizon%50===0&&horizon<=1500)
  const file=path.join(base,tag,slot+'.json')
  const meta=JSON.parse(fs.readFileSync(path.join(base,tag,slot+'.meta.json')))
  const {seed,rotation,seat,keys,tick,digest}=meta
  const source=fs.readFileSync(file)
  assert.equal(hash(source),digest)
  assert.equal(meta.engine,require('@screeps/engine/package.json').version)
  const {r,job}=require('./pursuit.cjs').build(meta.index,variant)
  if(guard)assert.deepEqual(job,require('./pursuit-'+variant+'-lock.json').find(x=>x.index===meta.index))
  assert.equal(hash(JSON.stringify(r.modules)),meta.code)
  assert.equal(meta.tick,slot)
  assert.equal(tag,'seat'+meta.index)
  assert.equal(seed,job.seed)
  assert.equal(rotation,job.rotation)
  const {world:{rooms},players}=r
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
    if(trace&&name==='engine_processor')trace.attach(library,work,r.world,players,tick,horizon)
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
    const scripts=await Promise.all(ids.map(user=>db['users.code'].findOne({user})))
    for(const [i,s] of scripts.entries())assert.equal(require('../four/map.cjs').hash(s.modules),job.hashes[i])
    const record=scripts[seat]
    for(const id of ids)await pubsub.subscribe('user:'+id+'/console',s=>{
      const message=JSON.parse(s)
      if(message.error)failed=message.error
    })
    const initial=(await db.users.findOne({_id:user})).gcl
    const startMatch=async()=>{await server.start()}
    const read=async t=>{
      if(t)await server.tick()
      if(failed)throw Error(failed)
      const [[all,logs],...mem]=await Promise.all([engine.snapshot(server.common.storage,rooms,t<=1),
        ...keys.map(k=>env.get(k).then(JSON.parse))])
      return {all,logs,mem}
    }
    const result=await execute({server,startMatch,read,C,record,db,env,user,keys,meta,rooms,players,owner,world:r.world,scripts,ids})
    if(trace)result.trace=trace.read(work)
    assert.equal((await db.users.findOne({_id:user})).gcl-initial,result.frames.at(-1).stats[seat].upgrades)
    result.endTime=+await server.world.gameTime
    assert.equal(result.endTime,tick+horizon+1)
    if(failed)throw Error(failed)
    clearTimeout(timeout)
    server.stop()
    return result
  }catch(e){fail(e)}
}
module.exports={resume}
