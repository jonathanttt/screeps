'use strict'
// Two public-opponent calibration legs. No order or role data from
// the guest's Memory enters the report or another player's code.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {load}=require('./tooangel.cjs'),{mineral}=require('./probe.cjs')
const {build}=require('../diagnostic/pursuit.cjs'),{hash}=require('../four/map.cjs')
const {measures}=require('../../v22/publish.cjs'),{read,income}=require('../engine/score.cjs')
const root=path.join(__dirname,'scratch','guest')
const homes=['W4N2','W2N2']
function fault(msg){
  return !!msg.error||/\b(error|exception|crashed|stack trace)\b/i.test(JSON.stringify(msg.messages?.log||[]))
}
async function setup(w,world,j){
  await w.addRoomObject(world.rooms[j],'mineral',...mineral(world,j),{mineralType:'O',mineralAmount:50000,density:3})
}
function make(leg,limit=20000,opponent='TooAngel'){
  assert(['TooAngel','Overmind'].includes(opponent))
  const bunker=opponent==='Overmind'?require('./overmind.cjs'):null
  assert([0,1].includes(leg))
  const {r,job}=build(leg?2:0,'Greed')
  assert.deepEqual(job,require('../diagnostic/pursuit-Greed-lock.json').find(x=>x.index===job.index))
  const world=r.world
  const players=homes.map(h=>r.players.find(p=>world.rooms[p.room]===h))
  assert.equal(players[leg].version,'Greed')
  if(bunker)for(const p of players){
    // Both programs must play both positions. Do not move the spawn
    // when rotating or compare this score directly to the TooAngel pair.
    p.spawn=bunker.place(world,p.room).spawn
    world.spawns[world.homes.indexOf(p.room)]=p.spawn
  }
  const seat=1-leg,up=bunker?bunker.load():load(),guest=players[seat]
  Object.assign(guest,{version:opponent,build:up.source.revision,role:'guest',hash:hash(up.modules)})
  players[leg].role='challenger'
  const modules=[]
  modules[leg]=r.modules[job.seat]
  modules[seat]=up.modules
  const variant=bunker?'PoolBunker':'PoolPublicCheck'
  const protocol={seed:world.seed,leg,limit,variant,source:up.source,engine:'4.4.3',cpu:300,
    rooms:world.rooms,terrain:hash(world.terrain),minerals:world.rooms.map((_,j)=>mineral(world,j)),
    coords:world.coords,controllers:world.controllers,homes,spawns:players.map(p=>p.spawn),
    guestDigest:guest.hash,program:job.normalized[3],entrant:players[leg].hash}
  if(bunker)protocol.initialMemory=bunker.initialMemory
  const match={world,players,modules,candidate:leg,pressure:false,remoteHash:players[leg].hash}
  return {guest:{seat,fault,setup,initialMemory:protocol.initialMemory},match,protocol}
}
function pair(limit,opponent){
  const p=[0,1].map(i=>make(i,limit,opponent).protocol)
  assert.deepEqual({...p[1],leg:0,entrant:p[0].entrant},p[0])
  assert.notEqual(p[0].entrant,p[1].entrant)
  return p
}
const file=p=>path.join(root,'results',[p.variant,p.seed,p.leg,p.limit].join('-')+'.json.gz')
function rimPlan(p){
  assert.equal(p.variant,'PoolBunker')
  return {...p,variant:'PoolRim',wallTerrain:require('./rim.cjs').rim(p)}
}
function boundaryPlan(p){
  return {...rimPlan(p),variant:'PoolBoundary',actionLog:'harvest-container-v1'}
}
function run(leg,limit,port,opponent='TooAngel',mode='normal'){
  assert(Number.isInteger(port)&&port>=39000&&port<=41000)
  assert(process.execArgv.includes('--no-node-snapshot'))
  const {guest,match,protocol:original}=make(leg,limit,opponent)
  const diagnostic=mode==='diagnose',p=mode==='boundary'?boundaryPlan(original):mode==='rim'?rimPlan(original):original
  const bunker=opponent==='Overmind'
  assert.deepEqual(original,require(bunker?'./overmind-pair.json':'./pair.json')[leg])
  if(bunker)validateProbe(require('./overmind-check.json'),original)
  const refused={}
  if(p.wallTerrain){
    guest.setup=async(w,world,j)=>{
      await setup(w,world,j)
      await require('./rim.cjs').complete(w,world,j)
    }
  }
  assert(!fs.existsSync(file(p)),'result already exists')
  let lastTick=0
  // Capture only the first failure, never regular messages or player Memory.
  // Isolate failed attempts so they cannot replace a score or a partial trace.
  const dir=diagnostic?fs.mkdtempSync(path.join(root,'diagnose-'+leg+'-')):root
  if(diagnostic||p.wallTerrain){
    if(diagnostic)console.log('diagnostic',path.basename(dir))
    guest.fault=msg=>{
      if(!(p.actionLog?require('./boundary.cjs').monitor(msg,refused):fault(msg)))return false
      const detail=String(msg.error||JSON.stringify((msg.messages?.log||[]).map(require('./boundary.cjs').clean))).replace(/[a-zA-Z0-9_.-]{42,}/g,'[omitted]').slice(0,540)
      console.error('guest failure after T'+lastTick,JSON.stringify(detail))
      return true
    }
  }
  const first=[{},{}],ids=new Map(),units=new Set()
  process.argv.splice(2,process.argv.length-2,leg,limit,port,p.seed,p.variant)
  require('../../v22/engine.cjs').startMatch({guest,dir,measure:true,match:()=>match,
    observe({tick,result,all,logs,owner,C}){
      lastTick=tick
      if(tick===1)result.duelCheck={protocol:p,first,...(p.actionLog?{refused}:{})}
      for(const c of all){
        if(c.type!=='creep')continue
        const i=owner(c)
        if(i<0)continue
        ids.set(c._id,i)
        const f=first[i]
        if(!units.has(c._id)){
          f.born=(f.born||0)+1
          f.spawn??=tick
          units.add(c._id)
        }
        if(c.room!==homes[i])f.cross??=tick
      }
      for(const [j,raw] of logs.entries())for(const e of JSON.parse(raw||'[]')){
        const i=ids.get(e.objectId)
        if(i==null)continue
        const f=first[i]
        if(e.event===C.EVENT_HARVEST){
          f.harvest??=tick
          if(p.rooms[j]!==homes[i])f.remote??=tick
        }
        if(e.event===C.EVENT_UPGRADE_CONTROLLER)f.upgrade??=tick
        if(e.event===C.EVENT_TRANSFER&&p.rooms[j]===homes[i]&&e.data.resourceType===C.RESOURCE_ENERGY)f.transfer??=tick
      }
    }})
}
function validateProbe(c,p){
  assert.equal(p.variant,'PoolBunker')
  assert(!c.synthetic)
  assert.deepEqual(c.source,p.source)
  assert.deepEqual(p.initialMemory,{rooms:{},flags:{}})
  assert.deepEqual(c.initialMemory,p.initialMemory)
  assert.equal(c.engine,p.engine)
  assert.equal(c.seed,p.seed)
  assert.equal(c.home,p.homes[1])
  assert.deepEqual(c.site.spawn,p.spawns[1])
  assert(c.tick===c.limit&&c.limit>=1000&&c.cpu.complete&&c.ready&&!c.failure&&c.errors===0)
  for(const key of ['spawn','harvest','transfer','upgrade'])assert(c.first[key]>0&&c.first[key]<=c.tick)
}
function summary(d,p){
  assert.equal(d.engine,p.engine)
  assert.deepEqual(d.duelCheck.protocol,p)
  assert.equal(d.complete,true)
  assert.equal(d.recorded,p.limit)
  assert.equal(hash(d.terrain),p.terrain)
  assert.deepEqual(d.players.map(o=>o.spawn),p.spawns)
  const k=d.frames.length-1,f=d.frames[k]
  assert.equal(f.tick,p.limit)
  const sides=d.players.map((o,i)=>{
    assert.equal(o.hash,p.leg===i?p.entrant:p.guestDigest)
    const first=d.duelCheck.first[i]
    const status=first.harvest&&first.upgrade&&first.transfer&&first.spawn&&d.performance[i].complete
    const v=measures(d.frames,k,i)
    return {player:o.version,home:d.rooms[o.room],first,valid:!!status,
      rcl:v.rcl,score:v.score,upgrades:v.upgrades,net:income(f,i),remote:f.scores[i].remoteHarvest,
      delivered:v.delivered,spawn:v.spawn,stock:v.storage,cpu:d.performance[i].cpu}
  })
  assert.deepEqual(sides.map(x=>x.home),homes)
  assert.equal(sides[p.leg].player,'Greed')
  assert.equal(sides[1-p.leg].player,['PoolBunker','PoolRim','PoolBoundary'].includes(p.variant)?'Overmind':'TooAngel')
  const check={sides,contacts:d.pairs[0].roomTicks,valid:sides.every(x=>x.valid)}
  if(p.actionLog){
    const refusals=Object.values(d.duelCheck.refused)
    for(const a of refusals)assert(a.code<0&&a.count>0&&p.rooms.includes(a.room)&&a.first>0&&a.last<=p.limit)
    // Keep action-constrained games out of the clean winning record.
    check.refusals=refusals
    check.clean=check.valid&&refusals.length===0
  }
  return check
}
if(require.main===module){
  const [op,leg,port,name]=process.argv.slice(2)
  assert(!name||op==='run'||op==='diagnose')
  const bunker=op==='run'?name==='Overmind':leg==='Overmind'
  const manifest=bunker?'overmind-pair.json':'pair.json'
  if(op==='diagnose'||op==='rim'||op==='boundary')return run(+leg,20000,+port,'Overmind',op)
  if(op!=='run')assert(!leg||bunker)
  if(op==='pin'){
    const p=pair(20000,bunker?'Overmind':'TooAngel')
    fs.writeFileSync(path.join(__dirname,manifest),JSON.stringify(p,null,2)+'\n',{flag:'wx'})
  }else if(op==='run')run(+leg,20000,+port,name)
  else if(op==='report'){
    const data=require('./'+manifest).map(p=>summary(read(file(p)),p))
    fs.writeFileSync(path.join(__dirname,bunker?'overmind-score.json':'public-check.json'),JSON.stringify(data,null,2)+'\n')
    console.log(JSON.stringify(data))
  }else throw Error('choose pin, run or report')
}
module.exports={boundaryPlan,rimPlan,fault,make,pair,summary,file,setup,validateProbe,run}
