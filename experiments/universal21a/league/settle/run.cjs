'use strict'
// Local controlled comparison. The prospective Spawn position is a fixed input.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
const {setup,home,north}=require('../../v22/pressure/lab/world.cjs')
const {release}=require('../../v22/pressure/lab/c7.cjs')
const {hash}=require('../four/map.cjs')
const route=require('../industry/route-results.json'),room='E53N16'
const variants=['remote','flex','pair']
const base=path.join(__dirname,'scratch')
function code(mode){
  const adaptive=mode==='growth'||mode==='full'
  assert(variants.includes(mode)||mode==='town'||mode==='step'||adaptive)
  const {version,modules}=release()
  const [x,y]=route.candidate.xy
  const plan={mode,x,y,room,home}
  if(mode!=='remote'){
    modules.invest=fs.readFileSync(path.join(__dirname,'invest.js'),'utf8').replaceAll('\r\n','\n')
    modules.bootstrap=fs.readFileSync(path.join(__dirname,'bootstrap.js'),'utf8').replaceAll('\r\n','\n')
    modules.main+='\nconst economic=module.exports.loop;module.exports.loop=()=>{economic();require("invest").run('+JSON.stringify(plan)+')}\n'
  }
  if(mode==='town'||mode==='step'||adaptive){
    modules.local=fs.readFileSync(path.join(__dirname,'local.js'),'utf8').replaceAll('\r\n','\n')
    modules.main+='\nconst launch=module.exports.loop;module.exports.loop=()=>{launch();const sp=Object.values(Game.spawns).find(s=>s.my&&s.room.name==="'+room+'");if(sp)require("local").run('+JSON.stringify(plan)+',sp)}'
    modules.invest=modules.invest.replace("plan.mode==='pair'","plan.mode==='"+mode+"'")
    if(mode==='step'||adaptive){
      modules.step=fs.readFileSync(path.join(__dirname,'step.js'),'utf8').replaceAll('\r\n','\n')
      modules.local=require('./step.cjs').patch(modules.local)
      if(adaptive){
        modules.policy=fs.readFileSync(path.join(__dirname,'policy.js'),'utf8').replaceAll('\r\n','\n')
        const hook='const s=v.outposts?.rooms[plan.room]'
        assert(modules.invest.includes(hook)&&modules.local.includes('const site=step.invest('))
        modules.invest=modules.invest.replace(hook,hook+"\n  if(!require('policy').allow(plan))return")
        modules.local=modules.local.replace('const site=step.invest(r,spawn,ready,state)',
          "const site=require('policy').extension(r,ready,lines)?step.invest(r,spawn,ready,state):null")
        assert(modules.local.includes("require('policy')"))
      }
    }
  }
  return {version,modules,plan}
}
async function run(mode,limit,port){
  assert(process.execArgv.includes('--no-node-snapshot'))
  assert(Number.isSafeInteger(limit)&&limit>0&&limit<=10000&&Number.isInteger(port)&&port>39000&&port<41000)
  os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
  const {version,modules,plan}=code(mode)
  const adaptive=!!modules.policy
  fs.mkdirSync(base,{recursive:true})
  const dir=fs.mkdtempSync(path.join(base,mode+'-'))
  const dest=path.join(base,mode+'-'+limit+'-'+hash(modules).slice(0,12)+'.json')
  if(fs.existsSync(dest))return console.log('already ran',dest)
  process.env.STORAGE_HOST='127.0.0.1'
  const server=new ScreepsServer({port,path:dir,logdir:path.join(dir,'logs'),modfile:path.join(dir,'mods.json')})
  const runner=path.join(dir,'runner.json'),mod=path.join(dir,'shard.cjs')
  fs.writeFileSync(mod,`module.exports=config=>{if(config.engine)config.engine.on('playerSandbox',s=>s.run("Game.shard.name='shard3';"))}`)
  fs.writeFileSync(runner,JSON.stringify({mods:[mod],bots:{}}))
  const start=server.startProcess.bind(server)
  require('../../../economy/tri/engine.cjs').accelerated(server,(name,lib,env)=>start(name,lib,name==='engine_runner'?{...env,MODFILE:runner}:env),1)
  let tick=0,err
  server.on('error',e=>{err=e})
  try{
    const {key,bot}=await setup(server,TerrainMatrix,modules,'peace',undefined,'north',true)
    const {db,env,pubsub}=server.common.storage,C=server.constants
    const objects=db['rooms.objects']
    await db.users.update({_id:bot.id},{$set:{gcl:mode==='full'?0:4955732}})
    await objects.update({room,type:'controller'},{$set:{reservation:null}})
    await objects.update({room,type:'source'},{$set:{energy:1500,energyCapacity:1500}})
    const south=route.snapshot.rooms[1]
    for(const [x,y] of south.roads)await server.world.addRoomObject(room,'road',x,y,{hits:C.ROAD_HITS,hitsMax:C.ROAD_HITS,nextDecayTime:1000})
    await server.world.addRoomObject(room,'mineral',...south.ore,{mineralType:'L',mineralAmount:25240,density:2})
    const st=JSON.parse(await env.get(key))
    st.v13e.outposts={home,rooms:{},delivered:0,target:north}
    await env.set(key,JSON.stringify(st))
    await pubsub.subscribe('user:'+bot.id+'/console',raw=>{const msg=JSON.parse(raw);if(msg.error)err=new Error(msg.error)})
    const book=rows=>new Map(rows.map(o=>[o._id,o])),mine=o=>o?.user===bot.id
    let before=book(await objects.find({})),mem=st
    const born=new Set(before.keys()),totals={home:0,north:0,south:0,exported:0,spawn:0,project:0,upgrades:0,southUp:0,construction:0}
    const frames=[],orders=[],first={}
    const data={plan,limit,engine:require('@screeps/engine/package.json').version,version,script:hash(modules),frames,orders,first}
    assert.equal(data.engine,'4.4.3')
    await server.start()
    for(tick=1;tick<=limit;tick++){
      await server.tick()
      if(err)throw err
      const [list,raw,...logs]=await Promise.all([objects.find({}),env.get(key),...[home,north,room].map(n=>env.hget(env.keys.ROOM_EVENT_LOG,n))])
      const m=JSON.parse(raw),status=m.v13eStatus
      assert(status.ok&&status.tick===tick&&status.version===version,status.error||'missing tick')
      const ctrl=list.find(o=>o.room===room&&o.type==='controller')
      const town=list.find(o=>o.room===room&&o.type==='spawn'&&mine(o))
      const site=list.find(o=>o.room===room&&o.structureType==='spawn'&&o.type==='constructionSite'&&mine(o))
      const cash=list.find(o=>o.room===home&&o.type==='storage'&&mine(o)).store.energy
      for(const [i,log] of logs.entries())for(const e of JSON.parse(log||'[]')){
        const c=before.get(e.objectId),d=e.data
        if(!mine(c))continue
        if(e.event===C.EVENT_HARVEST)totals[['home','north','south'][i]]+=d.amount
        if(e.event===C.EVENT_UPGRADE_CONTROLLER)totals[i?'southUp':'upgrades']+=d.amount
        if(i===2&&e.event===C.EVENT_BUILD)totals.construction+=d.energySpent??d.amount
        if(!i&&e.event===C.EVENT_TRANSFER&&d.resourceType===C.RESOURCE_ENERGY&&mem.creeps[c.name]?.role==='rc'){
          const target=mem.creeps[c.name].target
          if(target===room){totals.exported+=d.amount;first.delivery??=tick}
          if(target===north)totals.returned=(totals.returned||0)+d.amount
        }
      }
      for(const o of list)if(mine(o)&&o.type==='creep'&&!born.has(o._id)){
        born.add(o._id)
        const a=m.creeps[o.name],cost=o.body.reduce((s,p)=>s+C.BODYPART_COST[p.type],0)
        totals.spawn+=cost
        if(a.settler)totals.project+=cost
        if(a.job){
          first.localSpawn??=tick
          totals.townSpend=(totals.townSpend||0)+cost
        }
        orders.push([tick,a.settler||a.job||a.role,a.pioneerJob||a.target||null,cost])
      }
      const pending=m.invest?.pending
      const appeared=pending&&list.some(o=>o.type==='creep'&&mine(o)&&o.name===pending.name)
      assert.equal(totals.project,(m.invest?.paid||0)+(appeared?pending.bill:0))
      if(mine(ctrl))first.claim??=tick
      if(site)first.site??=tick
      if((mode==='step'||adaptive)&&list.some(o=>o.room===room&&o.type==='extension'&&mine(o)))first.extension??=tick
      if(town)first.built??=tick
      if(m.invest?.proved)first.proof=m.invest.proved
      if(tick===1||tick%100===0||tick===limit){
        const crew=list.filter(c=>c.type==='creep'&&mine(c)&&m.creeps[c.name]?.settler)
        const live=crew.map(c=>[m.creeps[c.name].slot??'c',c.room,c.x,c.y,c.store.energy||0])
        const row={tick,...totals,cash,missed:m.invest?.missed||0,level:ctrl.level,progress:town?15000:site?.progress||0,
          ttl:ctrl.downgradeTime?ctrl.downgradeTime-tick:null,phase:m.settle?.[room]?.phase||'-',live}
        if(adaptive)row.decision=m.colonyPolicy?.[room]||null
        if(mode==='town'||mode==='step'||adaptive){
          const locals=list.filter(o=>o.type==='creep'&&mine(o)&&m.creeps[o.name]?.job)
          row.localUnits=locals.map(o=>[m.creeps[o.name].job,m.creeps[o.name].slot,o.x,o.y,o.store.energy||0])
          row.bank=town?.store?.energy??0
          if(mode==='step'||adaptive)row.ext=list.find(o=>o.room===room&&o.type==='constructionSite'&&o.structureType==='extension')?.progress??(first.extension?3000:0)
        }
        frames.push(row)
        if(tick%500===0||tick===limit)console.log(JSON.stringify({mode,first,...row,block:m.v13e.outposts.rooms?.[room]?.blocked}))
      }
      before=book(list);mem=m
    }
    assert(!fs.readFileSync(path.join(dir,'logs','engine_processor.log'),'utf8').includes('Error processing room'))
    assert(totals.home&&totals.upgrades)
    fs.writeFileSync(dest,JSON.stringify(data)+'\n',{flag:'wx'})
    console.log(dest)
  }finally{server.stop()}
}
if(require.main===module)run(process.argv[2],+process.argv[3],+process.argv[4]).then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
module.exports={code,variants}
