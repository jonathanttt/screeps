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
function make(leg,limit=20000){
  assert([0,1].includes(leg))
  const {r,job}=build(leg?2:0,'Greed')
  assert.deepEqual(job,require('../diagnostic/pursuit-Greed-lock.json').find(x=>x.index===job.index))
  const world=r.world
  const players=homes.map(h=>r.players.find(p=>world.rooms[p.room]===h))
  assert.equal(players[leg].version,'Greed')
  const seat=1-leg,up=load(),guest=players[seat]
  Object.assign(guest,{version:'TooAngel',build:up.source.revision,role:'guest',hash:hash(up.modules)})
  players[leg].role='challenger'
  const modules=[]
  modules[leg]=r.modules[job.seat]
  modules[seat]=up.modules
  const variant='PoolPublicCheck'
  const protocol={seed:world.seed,leg,limit,variant,source:up.source,engine:'4.4.3',cpu:300,
    rooms:world.rooms,terrain:hash(world.terrain),minerals:world.rooms.map((_,j)=>mineral(world,j)),
    coords:world.coords,controllers:world.controllers,homes,spawns:players.map(p=>p.spawn),
    guestDigest:guest.hash,program:job.normalized[3],entrant:players[leg].hash}
  const match={world,players,modules,candidate:leg,pressure:false,remoteHash:players[leg].hash}
  return {guest:{seat,fault,setup},match,protocol}
}
function pair(limit){
  const p=[0,1].map(i=>make(i,limit).protocol)
  assert.deepEqual({...p[1],leg:0,entrant:p[0].entrant},p[0])
  assert.notEqual(p[0].entrant,p[1].entrant)
  return p
}
const file=p=>path.join(root,'results',[p.variant,p.seed,p.leg,p.limit].join('-')+'.json.gz')
function run(leg,limit,port){
  assert(process.execArgv.includes('--no-node-snapshot'))
  const {guest,match,protocol:p}=make(leg,limit)
  assert.deepEqual(p,require('./pair.json')[leg])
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
  assert.equal(sides[1-p.leg].player,'TooAngel')
  return {sides,contacts:d.pairs[0].roomTicks,valid:sides.every(x=>x.valid)}
}
if(require.main===module){
  const [op,leg,port]=process.argv.slice(2)
  if(op==='pin'){
    const p=pair(20000)
    fs.writeFileSync(path.join(__dirname,'pair.json'),JSON.stringify(p,null,2)+'\n',{flag:'wx'})
  }else if(op==='run')run(+leg,20000,+port)
  else if(op==='report'){
    const data=require('./pair.json').map(p=>summary(read(file(p)),p))
    fs.writeFileSync(path.join(__dirname,'public-check.json'),JSON.stringify(data,null,2)+'\n')
    console.log(JSON.stringify(data))
  }else throw Error('choose pin, run or report')
}
module.exports={fault,make,pair,summary,file,setup}
