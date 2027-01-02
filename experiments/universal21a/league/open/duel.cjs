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
function run(leg,limit,port,opponent='TooAngel'){
  assert(Number.isInteger(port)&&port>=39000&&port<=41000)
  assert(process.execArgv.includes('--no-node-snapshot'))
  const {guest,match,protocol:p}=make(leg,limit,opponent)
  const bunker=opponent==='Overmind'
  assert.deepEqual(p,require(bunker?'./overmind-pair.json':'./pair.json')[leg])
  if(bunker)validateProbe(require('./overmind-check.json'),p)
  assert(!fs.existsSync(file(p)),'result already exists')
  const first=[{},{}],ids=new Map(),units=new Set()
  process.argv.splice(2,process.argv.length-2,leg,limit,port,p.seed,p.variant)
  require('../../v22/engine.cjs').startMatch({guest,dir:root,measure:true,match:()=>match,
    observe({tick,result,all,logs,owner,C}){
      if(tick===1)result.duelCheck={protocol:p,first}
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
  assert.equal(sides[1-p.leg].player,p.variant==='PoolBunker'?'Overmind':'TooAngel')
  return {sides,contacts:d.pairs[0].roomTicks,valid:sides.every(x=>x.valid)}
}
if(require.main===module){
  const [op,leg,port,name]=process.argv.slice(2)
  assert(!name||op==='run')
  const bunker=op==='run'?name==='Overmind':leg==='Overmind'
  const manifest=bunker?'overmind-pair.json':'pair.json'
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
module.exports={fault,make,pair,summary,file,setup,validateProbe,run}
