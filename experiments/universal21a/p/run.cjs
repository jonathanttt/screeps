'use strict'
const {startMatch}=require('../i/run.cjs')
const {match,hash}=require('./match.cjs')
const {observe:combat}=require('../l/run.cjs')
const assert=require('node:assert/strict')
function checked(seed,rotation,v){
 const r=match(seed,rotation,v)
 const draw=require('./draw.json')
 if(Number(process.argv[3])===20000){
  const p=require('./protocol.json'),map=p.maps.find(m=>m.seed===seed)
  assert(map&&map.rotation===rotation)
  assert.equal(map.terrain,hash(r.world.terrain))
  assert.deepEqual(map.programs,r.modules.map(hash))
  assert.deepEqual(map.starts,r.players.map(x=>[x.version,x.room,x.spawn]))
 }else assert(!draw.seeds.includes(seed),'use non-scoring worlds for smoke tests')
 return r
}
const assignments=new Map()
const receipts=require('./receipts.cjs').createReceipts()
function observe(frame){
 const {tick,result,switchI,candidate,mem,all,owner,logs,C}=frame
 combat(frame)
 result.pStats=receipts.step(frame)
 const econ=mem[candidate].v13eStatus?.remote?.n
 const other=mem[result.players.findIndex(p=>p.version==='V18.C')].v21i.counter
 const frontline=result.nStats??={visited:{},firstOffer:null,maxActive:0,multiTicks:0,retaliationTicks:0,counterShots:0,ownShots:0,paid:0,back:0,byRole:{}}
 for(const c of all)if(c.type==='creep'&&owner(c)===candidate){
  if(!c.spawning)frontline.visited[c.room]??=tick
  const m=mem[candidate].creeps?.[c.name]
  if(!m?.remote||!m.v13e||assignments.has(c._id))continue
  assignments.set(c._id,m.role)
  if(!c.spawning)continue
  const cost=c.body.reduce((n,p)=>n+C.BODYPART_COST[p.type],0)
  frontline.paid+=cost
  frontline.byRole[m.role]=(frontline.byRole[m.role]||0)+cost
 }
 const raw=logs[result.players[candidate].room]
 for(const e of Array.isArray(raw)?raw:JSON.parse(raw||'[]')){
  if(e.event===C.EVENT_TRANSFER&&assignments.has(e.objectId)&&e.data.resourceType===C.RESOURCE_ENERGY)frontline.back+=e.data.amount
 }
 if(other?.retaliation)frontline.retaliationTicks++
 frontline.counterShots+=other?.retaliatoryShots||0
 frontline.ownShots+=switchI.counter?.shots||0
 if(econ){
  if(econ.last)frontline.firstOffer??=tick
  const n=econ.active.length
  frontline.maxActive=Math.max(frontline.maxActive,n)
  if(n>1)frontline.multiTicks++
 }
 if(tick===1||tick%50===0||tick===result.limit){
  if(tick%1000===0)console.log('INVEST '+JSON.stringify({tick,...result.pStats,started:econ?.package?.started||0,plan:econ?.package?.plan?.next||null,paid:econ?.package?.paid||0,controlled:econ?.package?.controlled||0,sites:econ?.infra?.roadSites||0,guards:econ?.infra?.escortCount||0}))
  const current=econ||result.frames.at(-1)?.switchI.n||{seen:0,active:[],paid:0,back:0,reinvest:0,last:null,sites:[]}
  switchI.n={...current,executed:{...result.pStats},active:econ?econ.active:[],bookPaid:current.paid,bookBack:current.back,paid:frontline.paid,back:frontline.back}
 }
}
if(require.main===module)startMatch({dir:__dirname,match:checked,observe})
module.exports={checked,observe}
