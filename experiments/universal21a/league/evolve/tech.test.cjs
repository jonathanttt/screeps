'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const {match,hash}=require('../four/map.cjs')
const {apply}=require('./tech.cjs')
const {first}=require('./genes.cjs')
const r=match(require('../four/draw.json').smoke,0,['E','B','Counter+','C'])
const base=r.modules[r.candidate],before=hash(base)

function fixture(program=apply(base)){
  const status={
    decision:{mode:'reserve',reason:'watch',metrics:{
      net:23.15,remoteNet:7.86,home:19.89,inbound:14.19,work:15,replace:0,threats:0,route:0
    }},
    economy:{stock:519,rate:8.53,mode:'reserve'}
  }
  const j={floor:false,reserve:0}
  const Memory={v13eStatus:status,v21i:{j}}
  const room={controller:{level:4},energyAvailable:350,energyCapacityAvailable:1000}
  const deps={
    kPlus:{invest:()=>6},leanBank:{allowUnload:()=>false},
    territory:{},expansion:{},he_territory:{},he_expansion:{}
  }
  const load=name=>{
    if(deps[name])return deps[name]
    const module={exports:{}}
    vm.runInNewContext(program[name]+(name.endsWith('u18remote')?'\nmodule.exports.unload=unload;unload.book={}':''),
      {module,Memory,Game:{time:1234},require:load,WORK:'work',CARRY:'carry',MOVE:'move',
       BODYPART_COST:{work:100,carry:50,move:50},CREEP_LIFE_TIME:1500,RESOURCE_ENERGY:'energy',OK:0})
    return deps[name]=module.exports
  }
  const unit=(role,field,slot,type,n)=>({
    memory:{role,field,slot},ticksToLive:900,body:Array(n).fill({type,hits:100}),
    getActiveBodyparts:p=>p===type?n:0
  })
  const fields=[0,1].map(i=>({i,weight:10,posts:[{},{}]}))
  const crew=fields.flatMap(f=>[unit('m',f.i,0,'work',5),unit('c',f.i,0,'carry',6)])
    .concat([0,1,2].map(slot=>unit('u',slot%2,slot,'work',5)))
  function next(prefix){
    return load(prefix+'u16scale').planSpawn({crew,sp:{room},fields,P:{costs:[10,10,0,0,12]},seatCount:10})
  }
  return {status,room,j,load,next}
}

test('apply composes with pressure and binds only the three budget genes',()=>{
  for(const g of first){
    const pressured=require('./pressure.cjs').apply(base,g)
    const m=apply(pressured,g)
    assert.equal(m.block,pressured.block)
    assert.equal(m.tech,apply(base,g).tech)
    assert.equal(m.tech,apply(base,{...g,raid:0,focus:0}).tech)
    for(const s of Object.values(m))new vm.Script(s)
  }
  assert.equal(hash(base),before)
  for(const g of [{techWork:41},{techFeed:7},{techReserve:2.5}])assert.throws(()=>apply(base,g))
})

for(const prefix of ['','he_']){
  test((prefix?'E':'F')+' phase: stored energy and net income unstick the measured 15-WORK ceiling',()=>{
    const old=fixture(base)
    assert(old.next(prefix).idle)
    assert.equal(old.status.homeBudget.target,15)
    const f=fixture()
    const job=f.next(prefix)
    assert.equal(f.status.homeBudget.target,20)
    assert.equal(job.memory.role,'u')
    assert.equal(job.body.filter(p=>p==='work').length,5)
    assert.equal(f.status.economy.fund,true)
    assert.equal(f.status.homeBudget.cost,700)
    f.status.decision.metrics.replace=200
    assert(f.next(prefix).idle)
    f.room.energyAvailable=900
    assert.equal(f.next(prefix).memory.role,'u')
  })
  test((prefix?'E':'F')+' phase: keep defensive, fleet and succession commitments',()=>{
    for(const hold of [{coverBid:true},{due:'rc'},{hold:true},{reserve:600}]){
      const f=fixture()
      Object.assign(f.j,hold)
      assert(f.next(prefix).idle)
    }
    for(const change of [{threats:1},{route:1},{loss:2},{net:12},{remoteNet:-1}]){
      const f=fixture()
      Object.assign(f.status.decision.metrics,change)
      assert(f.next(prefix).idle)
    }
    const f=fixture()
    f.status.economy.stock=50
    assert(f.next(prefix).idle)
    Object.assign(f.j,{floor:true,due:'c',field:1})
    const replacement=f.next(prefix)
    assert.equal(replacement.memory.role,'c')
    assert.equal(replacement.memory.field,1)
  })
  test((prefix?'E':'F')+' phase: spare remote energy can reach a dry flex seat without double booking',()=>{
    const f=fixture(),unload=f.load(prefix+'u18remote').unload
    const seat=(role,energy,near=true)=>({id:role,memory:{role},pos:{inRangeTo:()=>near},
      getActiveBodyparts:()=>5,store:{energy,getFreeCapacity:()=>100-energy}})
    const full=seat('u',50),dry=seat('w',0),away=seat('w',0,false)
    const deliveries=[]
    const c={memory:{},store:{energy:100},pos:{getRangeTo:()=>1},transfer:(t,e,n)=>{deliveries.push([t,n]);return 0}}
    const deliver=()=>unload(c,{room:f.room},[full,away,dry])
    deliver()
    assert.equal(deliveries[0][0],dry)
    assert.equal(deliveries[0][1],100)
    deliver()
    assert.equal(deliveries[1][0],full)
    unload.book={}
    f.j.coverBid=true
    deliver()
    assert.equal(deliveries[2][0],full)
  })
}
test('each gene bounds an independent decision',()=>{
  function target(g,net,stock){
    const f=fixture(apply(base,g))
    const m=f.status.decision.metrics
    m.work=20
    m.net=net
    f.status.economy.stock=stock
    return f.load('tech').plan(f.status,f.j,20,20,f.room).target
  }
  assert.equal(target({techWork:22},35,600),22)
  assert.equal(target({techWork:40},35,600),25)
  assert.equal(target({techFeed:32},35,600),20)
  assert.equal(target({techReserve:6},27,600),20)
  assert.equal(target({techReserve:1},27,600),25)
})
