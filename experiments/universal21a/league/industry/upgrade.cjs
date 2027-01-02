'use strict'
// node --no-node-snapshot upgrade.cjs
// Full engine, one RCL 6 room per treatment. All four accounts wait T1
// for one boost action, then perform identical upgrades on T2 through T101.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
const engine=require('../../../economy/tri/engine.cjs')
const n=process.argv.includes('--five')?5:10
const main=`
module.exports.loop=function(){
  const c=Game.creeps.worker
  function ok(code){if(code!==OK) throw Error('unexpected intent status '+code)}
  if(Game.time===1){
    const lab=c.room.find(FIND_MY_STRUCTURES).find(s=>s.structureType===STRUCTURE_LAB)
    if(lab)ok(lab.boostCreep(c,${n}))
    return
  }
  const bin=c.room.find(FIND_STRUCTURES).find(s=>s.structureType===STRUCTURE_CONTAINER)
  if(c.store.energy<=20&&bin.store.energy)ok(c.withdraw(bin,RESOURCE_ENERGY,Math.min(30,bin.store.energy)))
  ok(c.upgradeController(c.room.controller))
}`
async function run(){
  assert(process.execArgv.includes('--no-node-snapshot'))
  os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
  process.env.STORAGE_HOST='127.0.0.1'
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'industry-gh-'))
  const server=new ScreepsServer({port:39882,path:dir,logdir:path.join(dir,'logs'),modfile:path.join(dir,'mods.json')})
  engine.accelerated(server,server.startProcess.bind(server),1)
  const w=server.world,C=server.constants
  let failure=null
  server.on('error',e=>{failure=e})
  try{
    await w.reset()
    const {db,pubsub,env}=server.common.storage
    await env.del(env.keys.ACTIVE_ROOMS)
    const lanes=[],parts=[...Array(5).fill('move'),...Array(n).fill('work'),'carry']
    for(const [i,compound] of [null,'GH','GH2O','XGH2O'].entries()){
      const room='W'+(i+1)+'N2'
      await w.addRoom(room)
      await w.setTerrain(room,new TerrainMatrix())
      await w.addRoomObject(room,'controller',10,10,{level:0})
      await w.addRoomObject(room,'terminalNode',42,42,{hits:C.TERMINAL_NODE_HITS,hitsMax:C.TERMINAL_NODE_HITS,active:true})
      const bot=await w.addBot({username:'Research'+i,room,x:8,y:8,modules:{main}})
      await pubsub.subscribe('user:'+bot.id+'/console',raw=>{
        const msg=JSON.parse(raw)
        if(msg.error)failure=new Error(msg.error)
      })
      await db['rooms.objects'].update({room,type:'controller'},{$set:{level:6,safeMode:0,downgradeTime:15000}})
      const user=bot.id
      if(compound)await w.addRoomObject(room,'lab',12,12,{user,hits:C.LAB_HITS,hitsMax:C.LAB_HITS,
        cooldownTime:0,store:{energy:200,[compound]:300},
        storeCapacityResource:{energy:C.LAB_ENERGY_CAPACITY,[compound]:C.LAB_MINERAL_CAPACITY},storeCapacity:null})
      await w.addRoomObject(room,'container',11,13,{hits:C.CONTAINER_HITS,hitsMax:C.CONTAINER_HITS,
        store:{energy:100*n-50},storeCapacity:C.CONTAINER_CAPACITY,nextDecayTime:C.CONTAINER_DECAY_TIME_OWNED})
      await w.addRoomObject(room,'creep',11,12,{
        name:'worker',user,ageTime:1501,fatigue:0,spawning:false,store:{energy:50},storeCapacity:50,
        body:parts.map(type=>({type,hits:100})),hits:100*parts.length,hitsMax:100*parts.length,
        notifyWhenAttacked:false})
      lanes.push({room,compound,boostedParts:0,boostEnergy:0,boostMinerals:0,
        events:0,amount:0,energySpent:0,progress:0,upgradeStoreLoss:0})
    }
    const rooms=lanes.map(l=>l.room)
    const budget=require('../../e/cost.cjs').create(rooms,rooms.map((_,room)=>({room})),
      o=>rooms.indexOf(o.room),C,await db['rooms.objects'].find({type:'lab'}))
    await server.start()
    for(let tick=1;tick<=101;tick++){
      await server.tick()
      if(failure)throw failure
      const all=[],logs=[]
      for(const l of lanes){
        const objects=await w.roomObjects(l.room)
        all.push(...objects)
        const one=type=>objects.find(o=>o.type===type)
        const lab=one('lab'),worker=one('creep'),ctrl=one('controller')
        assert.equal(ctrl.level,6)
        const work=worker.body.filter(p=>p.type==='work')
        assert.equal(work.length,n)
        for(const p of work)assert.equal(p.boost||null,l.compound)
        const raw=JSON.parse(await env.hget(env.keys.ROOM_EVENT_LOG,l.room)||'[]')
        logs.push(raw)
        const events=raw.filter(e=>e.event===C.EVENT_UPGRADE_CONTROLLER)
        assert.equal(events.length,tick===1?0:1)
        if(tick===1){
          l.boostedParts=work.filter(p=>p.boost).length
          if(l.compound){
            l.boostEnergy=200-lab.store.energy
            l.boostMinerals=300-(lab.store[l.compound]||0)
            assert.equal(l.boostEnergy,20*n)
            assert.equal(l.boostMinerals,30*n)
          }
        }else{
          assert.equal(events[0].objectId,worker._id)
          const {amount,energySpent}=events[0].data
          assert.equal(energySpent,n)
          assert.equal(ctrl.progress-l.progress,amount)
          l.events++
          l.amount+=amount
          l.energySpent+=energySpent
        }
        l.progress=ctrl.progress
        l.upgradeStoreLoss=100*n-worker.store.energy-one('container').store.energy
        assert.equal(l.energySpent,l.upgradeStoreLoss)
        assert.equal(l.amount,l.progress)
      }
      budget.step(tick,all,logs,[])
      for(const [i,c] of budget.snapshot().entries()){
        assert(!c.labIncomplete)
        assert.equal(c.boostEnergy??0,lanes[i].boostEnergy)
        assert.equal(c.upgrade,lanes[i].upgradeStoreLoss)
      }
    }
    assert(!fs.readFileSync(path.join(dir,'logs','engine_processor.log'),'utf8').includes('Error processing room'))
    for(const l of lanes){
      assert.equal(l.energySpent,100*n)
      l.totalEnergy=l.energySpent+l.boostEnergy
      l.extraProgress=l.progress-lanes[0].progress
      l.pointsPerTotalEnergy=+(l.progress/l.totalEnergy).toFixed(4)
    }
    return {engine:require('@screeps/engine/package.json').version,rcl:6,body:{work:n,move:5,carry:1},
      start:2,end:101,upgradeEnergy:{worker:50,container:100*n-50},
      scenario:'Preplaced adjacent lab, worker and container. T1 boost or wait. No replenishment beyond the fixed container. Excludes spawn, construction, compound production, market and logistics.',
      notes:'amount and energySpent sum EVENT_UPGRADE_CONTROLLER. progress and upgradeStoreLoss come from the controller and combined worker + container stores. totalEnergy adds lab energy only.',
      lanes}
  }finally{server.stop()}
}
if(require.main===module)run().then(r=>{
  fs.writeFileSync(path.join(__dirname,n===5?'five-results.json':'upgrade-results.json'),JSON.stringify(r,null,2)+'\n')
  console.table(r.lanes);process.exit(0)
},e=>{console.error(e);process.exit(1)})
