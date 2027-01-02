'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {load}=require('./tooangel.cjs')
const engine=require('../../../economy/tri/engine.cjs')
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
const root=path.join(__dirname,'scratch')
function mineral(w,j){
  const taken=new Set([...w.coords[j],w.controllers[j],...w.homes.map((n,i)=>n===j?w.spawns[i]:null).filter(Array.isArray)].map(([x,y])=>50*y+x))
  const index=w.terrain[j].split('').findIndex((b,k)=>b==='1'&&k%50>3&&k%50<46&&k>=200&&k<2300&&!taken.has(k)&&[1,-1,50,-50].some(n=>w.terrain[j][k+n]==='0'))
  assert(index>=0)
  return [index%50,Math.floor(index/50)]
}
async function run(limit,port,opponent='TooAngel',stage){
  assert(!stage||stage==='jump3')
  assert(['TooAngel','Overmind'].includes(opponent))
  const bundle=opponent==='Overmind'?require('./overmind.cjs'):null
  assert(process.execArgv.includes('--no-node-snapshot')&&limit>=10&&limit<=20000&&port>=39000&&port<=41000)
  const {modules,source}=bundle?bundle.load():load()
  const {r}=require('../diagnostic/pursuit.cjs').build(1,'Long')
  const w=r.world,p=r.players.find(x=>w.rooms[x.room]==='W2N2')
  assert(p)
  const home=w.rooms[p.room]
  const site=bundle?.place(w,p.room)
  if(site){p.spawn=site.spawn;w.spawns[w.homes.indexOf(p.room)]=site.spawn}
  fs.mkdirSync(root,{recursive:true})
  const dir=fs.mkdtempSync(path.join(root,'check-'))
  process.env.STORAGE_HOST='127.0.0.1'
  const server=new ScreepsServer({port,path:dir,logdir:path.join(dir,'logs'),modfile:path.join(dir,'mods.json')})
  const start=server.startProcess.bind(server)
  engine.accelerated(server,start,1)
  const out={source,site,engine:require('@screeps/engine/package.json').version,seed:w.seed,home,limit,
    first:{},errors:0,logs:0,harvest:0,upgrade:0,transfer:0,born:0,remote:0}
  const dest=path.join(dir,'check.json')
  console.log('non-scoring check',dest)
  let tick=0
  const stop=e=>{
    out.tick=tick
    if(e){out.failure=String(e.message||e).slice(0,180);console.error(out.failure)}
    fs.writeFileSync(dest,JSON.stringify(out,null,2)+'\n')
    server.stop()
    process.exit(e?1:0)
  }
  server.on('error',stop)
  try{
    const world=server.world,C=server.constants
    await world.reset()
    const {env,pubsub}=server.common.storage
    await env.del(env.keys.ACTIVE_ROOMS)
    for(const [j,name] of w.rooms.entries()){
      await world.addRoom(name)
      const t=new TerrainMatrix()
      for(let k=0;k<2500;k++)if(w.terrain[j][k]!=='0')t.set(k%50,Math.floor(k/50),w.terrain[j][k]==='1'?'wall':'swamp')
      assert.equal(t.serialize(),w.terrain[j])
      await world.setTerrain(name,t)
      for(const [x,y] of w.coords[j]){
        const energy=j===p.room?3000:1500
        await world.addRoomObject(name,'source',x,y,{energy,energyCapacity:energy})
      }
      await world.addRoomObject(name,'controller',...w.controllers[j],{level:0})
      const k=w.terrain[j].lastIndexOf('0',2448)
      await world.addRoomObject(name,'terminalNode',k%50,Math.floor(k/50),{hits:C.TERMINAL_NODE_HITS,hitsMax:C.TERMINAL_NODE_HITS,active:true})
      await world.addRoomObject(name,'mineral',...mineral(w,j),{mineralType:'O',mineralAmount:50000,density:3})
    }
    const bot=await world.addBot({username:'Guest',room:home,x:p.spawn[0],y:p.spawn[1],modules,cpu:300})
    if(bundle)out.initialMemory=bundle.initialMemory
    await env.set(env.keys.MEMORY+bot.id,JSON.stringify(out.initialMemory||{}))
    if(stage){
      // Smoke test the RCL 3 code path. This setup can never certify an entrant.
      out.synthetic=stage
      await server.common.storage.db['rooms.objects'].update({room:home,type:'controller'},
        {$set:{level:3,progress:0,downgradeTime:20000}})
    }
    const meter=require('../../v22/meter.cjs').meter(pubsub,bot.id)
    await pubsub.subscribe('user:'+bot.id+'/console',raw=>{
      const msg=JSON.parse(raw)
      out.logs++
      if(msg.error||/\b(error|exception|crashed|stack trace)\b/i.test(raw)){
        out.errors++
        if(out.errors<=2)console.error('T'+tick,String(msg.error||raw).replace(/[a-zA-Z0-9_.-]{42,}/g,'[omitted]').slice(0,470))
      }
    })
    await server.start()
    const born=new Set()
    for(tick=1;tick<=limit;tick++){
      await server.tick()
      if(out.errors>=3)throw Error('Repeated bot diagnostics, not eligible for scoring')
      const [all,logs]=await engine.snapshot(server.common.storage,w.rooms,tick===1)
      if(tick<=2||tick%100===0||tick===limit){
        const log=fs.readFileSync(path.join(dir,'logs','engine_processor.log'),'utf8')
        assert(!/Error processing room/.test(log),'processor error, inspect local logs')
      }
      for(const c of all)if(c.type==='creep'&&String(c.user)===String(bot.id)){
        if(!born.has(c._id)){out.born++;born.add(c._id);out.first.spawn??=tick}
        if(c.room!==home)out.first.cross??=tick
      }
      for(const [i,raw] of logs.entries())for(const {event,data} of JSON.parse(raw||'[]')){
        if(event===C.EVENT_HARVEST){out.first.harvest??=tick;out.harvest+=data.amount;if(i!==p.room)out.remote+=data.amount}
        if(event===C.EVENT_TRANSFER&&data.resourceType===C.RESOURCE_ENERGY&&i===p.room){out.first.transfer??=tick;out.transfer+=data.amount}
        if(event===C.EVENT_UPGRADE_CONTROLLER){out.first.upgrade??=tick;out.upgrade+=data.amount}
      }
      if(tick===10||tick%250===0||tick===limit)console.log(tick,out.first,out.born,out.upgrade,out.errors)
    }
    tick=limit
    if(!out.born){
      const state=JSON.parse(await env.get(env.keys.MEMORY+bot.id))
      console.log('diagnostic',state.myRooms,Object.keys(state.rooms?.[home]||{}),state.rooms?.[home]?.queue?.length)
    }
    out.cpu=meter.report(limit)
    out.ready=!stage&&!out.errors&&out.born>0&&out.harvest>0&&out.upgrade>0&&out.transfer>0&&out.cpu.complete
    stop()
  }catch(e){stop(e)}
}
if(require.main===module){
  os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
  run(+process.argv[2],+process.argv[3],process.argv[4],process.argv[5]).catch(e=>{console.error(e.message);process.exitCode=1})
}
module.exports={mineral}
