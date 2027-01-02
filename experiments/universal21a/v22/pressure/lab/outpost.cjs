'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {compile,hash}=require('./base.cjs'),{setup,home,north}=require('./world.cjs')
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
const west='E52N17',root=path.join(__dirname,'scratch','outpost')
const modes=['C6','Open','Split','Surplus','Swift'],scenarios=['roads','contact','north','cold']
function strategy(source,mode){
  if(mode==='Surplus')return require('./surplus.cjs').apply(source)
  if(mode!=='Swift')return require('./frontier.cjs').apply(source,mode)
  const m=require('./frontier.cjs').apply(source,'Split')
  const starter="['rm',[WORK,WORK,WORK,CARRY,MOVE]]"
  assert.equal(m.u18remote.split(starter).length,2)
  m.u18remote=m.u18remote.replace(starter,
    "['rm',sp.room.energyCapacityAvailable>=550?[WORK,WORK,WORK,CARRY,MOVE,MOVE,MOVE,MOVE]:[WORK,WORK,WORK,CARRY,MOVE]]")
  return m
}
const limit=1800
const file=(v,s)=>path.join(root,v+'-'+s+'.json')
const cost=(c,C)=>c.body.reduce((s,p)=>s+C.BODYPART_COST[p.type],0)
const signature=modules=>hash(JSON.stringify(modules))
async function run(mode,scenario,release){
  const south='E53N16'
  const trial=!!release
  const baseline=trial&&mode==='C6'
  const route=trial&&scenario==='cold'?south:west
  assert(modes.includes(mode)&&scenarios.includes(scenario))
  const dest=trial?path.join(root,release.version+'-'+scenario+'.json'):file(mode,scenario)
  assert(!fs.existsSync(dest))
  const dir=fs.mkdtempSync(path.join(root,'job-'))
  process.env.STORAGE_HOST='127.0.0.1'
  const server=new ScreepsServer({port:39892,path:dir,logdir:path.join(dir,'logs'),modfile:path.join(dir,'mods.json')})
  const runner=path.join(dir,'runner.json'),mod=path.join(dir,'shard.cjs')
  fs.writeFileSync(mod,`module.exports=config=>{if(config.engine)config.engine.on('playerSandbox',s=>s.run("Game.shard.name='shard3';"))}`)
  fs.writeFileSync(runner,JSON.stringify({mods:[mod],bots:{}}))
  const start=server.startProcess.bind(server)
  require('../../../../economy/tri/engine.cjs').accelerated(server,(name,lib,env)=>start(name,lib,name==='engine_runner'?{...env,MODFILE:runner}:env),1)
  let tick=0
  function stop(e){if(e)console.error('T'+tick,e.stack||e);server.stop();process.exit(e?1:0)}
  server.on('error',stop)
  try{
    const base=compile(),modules=trial?release.modules:strategy(base.modules,mode)
    const {key,bot,other,wave}=await setup(server,TerrainMatrix,modules,scenario==='north'?'block':'peace',undefined,'north',true)
    const {db,env,pubsub}=server.common.storage,C=server.constants
    const objects=db['rooms.objects']
    const add=(type,x,y,o)=>server.world.addRoomObject(west,type,x,y,o)
    await objects.update({room:route,type:'controller'},{$set:{reservation:null}})
    await objects.update({room:route,type:'source'},{$set:{energy:1500,energyCapacity:1500}})
    // Equal short-lived vision for the conditional comparisons. Cold gets none.
    if(scenario!=='cold')await add('creep',37,10,{user:bot.id,name:'witness',body:[{type:'move',hits:100}],
      hits:100,hitsMax:100,ageTime:201,store:{energy:0},storeCapacity:0,fatigue:0,actionLog:{}})
    for(const [x,y,progress] of [[12,35,355],[17,38,325]])
      await add('constructionSite',x,y,{user:other.id,structureType:'road',progress,progressTotal:1500})
    const state=JSON.parse(await env.get(key))
    state.v13e.outposts={home,rooms:{},delivered:0,target:north}
    await env.set(key,JSON.stringify(state))
    let err
    await pubsub.subscribe('user:'+bot.id+'/console',raw=>{const msg=JSON.parse(raw);if(msg.error)err=msg.error})
    const mine=x=>x?.user===bot.id
    const book=rows=>new Map(rows.map(o=>[o._id,o]))
    let before=book(await objects.find({})),mem=state
    const born=new Set(before.keys())
    const totals={local:0,north:0,west:0,westMined:0,spawn:0,pilot:0,upgrades:0,loss:0}
    const frames=[],orders=[],first={}
    const res={mode,scenario,limit,engine:require('@screeps/engine/package.json').version,
      version:release?.version||base.manifest.version,code:signature(modules),frames,orders,first}
    await server.start()
    for(tick=1;tick<=limit;tick++){
      await wave(tick)
      if(scenario==='contact'&&tick===750){
        const body=['move','move','ranged_attack','ranged_attack'].map(type=>({type,hits:100}))
        await add('creep',40,12,{name:'screen',user:other.id,body,hits:400,hitsMax:400,store:{energy:0},
          storeCapacity:0,ageTime:1100,fatigue:0,actionLog:{}})
      }
      await server.tick()
      if(err)throw Error(err)
      const [list,raw,...logs]=await Promise.all([objects.find({}),env.get(key),...[home,north,route].map(n=>env.hget(env.keys.ROOM_EVENT_LOG,n))])
      const next=book(list),m=JSON.parse(raw),v=m.v13e.outposts,st=m.v13eStatus
      assert(st.ok&&st.tick===tick,st.error||'missing tick')
      if(trial){
        assert.equal(st.version,release.version)
        if(st.remote?.secondary)assert.equal(st.remote.secondary,route)
      }
      const hurt=new Set()
      for(const [i,log] of logs.entries())for(const e of JSON.parse(log||'[]')){
        const c=before.get(e.objectId),d=e.data,t=before.get(d?.targetId)
        if(e.event===C.EVENT_ATTACK&&mine(t)&&t.type==='creep'&&!next.has(t._id))hurt.add(t)
        if(!mine(c))continue
        if(e.event===C.EVENT_HARVEST&&i!==1)totals[i?'westMined':'local']+=d.amount
        if(e.event===C.EVENT_UPGRADE_CONTROLLER)totals.upgrades+=d.amount
        if(i===0&&e.event===C.EVENT_TRANSFER&&d.resourceType===C.RESOURCE_ENERGY&&mem.creeps[c.name]?.role==='rc'){
          const target=mem.creeps[c.name].target
          assert([north,route].includes(target))
          const k=target===north?'north':'west'
          totals[k]+=d.amount
          first[k]??=tick
        }
      }
      for(const c of hurt)totals.loss+=cost(c,C)
      for(const c of list)if(mine(c)&&c.type==='creep'&&!born.has(c._id)){
        born.add(c._id)
        const p=m.creeps[c.name],price=cost(c,C)
        totals.spawn+=price
        if(p?.pilot)totals.pilot+=price
        orders.push([tick,p?.role,p?.target||null,price,!!p?.pilot])
      }
      const intel=v.rooms[route]
      if(intel?.seen)first.seen??=tick
      if(st.remote?.secondary===route)first.second??=tick
      if(totals.west>=totals.pilot&&totals.pilot>0)first.repaid??=tick
      if(tick>=750&&intel?.blocked)first.stop??=tick
      if(tick===1||tick%50===0||tick===limit){
        const stock=list.find(o=>o.type==='storage'&&mine(o))?.store.energy||0
        frames.push({tick,...totals,stock,primary:v.target,secondary:v.secondary||null,
          reason:intel?.blocked||null,afterSpawn:totals.local+totals.north+totals.west-totals.spawn})
      }
      before=next;mem=m
    }
    if(trial){
      res.route=route
      assert(totals.upgrades>0&&totals.local>0&&totals.north>0)
      if(scenario==='cold'&&!baseline)assert(totals.west>totals.pilot&&first.repaid)
      if(scenario==='contact'&&!baseline)assert(first.stop>=750&&first.stop<=752)
      if(route===south)for(const obj of [first,...frames]){
        for(const k of ['west','westMined'])if(k in obj){obj[k.replace('west','south')]=obj[k];delete obj[k]}
      }
    }
    console.log(mode,scenario,JSON.stringify([first,frames.at(-1)]))
    fs.writeFileSync(dest+'.tmp',JSON.stringify(res)+'\n')
    fs.renameSync(dest+'.tmp',dest)
    stop()
  }catch(e){stop(e)}
}
if(require.main===module){
  fs.mkdirSync(root,{recursive:true})
  if(process.argv[2]==='c6')run('C6',process.argv[3],{modules:compile().modules,version:compile().manifest.version}).catch(e=>{console.error(e);process.exitCode=1})
  else if(process.argv[2]==='c7')run('Surplus',process.argv[3],require('./c7.cjs').release()).catch(e=>{console.error(e);process.exitCode=1})
  else if(process.argv[2]==='run')run(process.argv[3],process.argv[4]).catch(e=>{console.error(e);process.exitCode=1})
  else{
    const os=require('node:os')
    os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
    for(const s of scenarios)for(const v of ['Split','C6','Open','Swift','Surplus']){
      if(fs.existsSync(file(v,s)))continue
      if(os.freemem()<1.25*1024**3){console.log('Low available memory');break}
      const r=require('node:child_process').spawnSync(process.execPath,['--no-node-snapshot',__filename,'run',v,s],{stdio:'inherit',windowsHide:true})
      if(r.status!==0)process.exit(1)
    }
  }
}
module.exports={file,modes,scenarios,limit,signature,strategy}
