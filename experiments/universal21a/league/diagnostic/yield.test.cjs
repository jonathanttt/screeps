'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {observe,choose,protect}=require('./yield-policy.js')
const {build,arms}=require('./yield-build.cjs')
const situation=()=>({n:100,tick:90,stock:200,lines:[{stock:1000,queue:0,delivery:40}]})
const lines=[{field:0,carry:15,mining:5}]
test('no purchase without sustained accessible surplus or safe return',()=>{
  const s=situation()
  assert.equal(choose(s,12,lines,21,true,false).role,'c')
  for(const patch of [{stock:300},{queue:.34}])
    assert.equal(choose({...s,lines:[{...s.lines[0],...patch}]},12,lines,21,true,false),undefined)
  for(const patch of [{mining:2},{carry:26}])
    assert.equal(choose(s,12,[{...lines[0],...patch}],21,true,false),undefined)
  assert.equal(choose(s,12,lines,-5,true,true),undefined)
  assert.equal(choose({...s,n:49},12,lines,21,true,true),undefined)
})
test('combined plan restores the last few workers first then funds the queue',()=>{
  const s=situation()
  assert.equal(choose(s,3,lines,19,true,true).role,'u')
  assert.equal(choose(s,10,lines,19,true,true).role,'c')
  assert.equal(choose(s,10,lines,19,false,true).role,'u')
  assert.equal(choose(s,18,lines,19,false,true),undefined)
  assert.equal(choose({...s,stock:12},10,lines,19,false,true),undefined)
})
test('last-tick repeat is ignored, missing tick resets rolling observations',()=>{
  const s={},f={i:0,pos:1,bay:2,delivery:40}
  const step=t=>observe(s,[{f}],[{pos:{isNearTo:()=>true},amount:170},{pos:{isNearTo:x=>x===2},amount:400}],[{amount:60}],[],t)
  step(5);step(5);step(6)
  assert.equal(s.n,2)
  assert.equal(s.lines[0].stock,170)
  step(9);assert.equal(s.n,1)
})
test('hold the spawn for bounded intervals and respect emergency orders',()=>{
  Object.assign(global,{Game:{time:91},Memory:{yieldState:situation()},WORK:'work',CARRY:'carry'})
  const sp={room:{name:'home',energyCapacityAvailable:450,controller:{level:3}}}
  const own=[{room:sp.room,memory:{v13e:true,role:'m',field:0},ticksToLive:600,getActiveBodyparts:()=>5}]
  const before={ok:true,paths:{costs:[10,10,0,0,54]},decision:{mode:'reserve',metrics:{net:19}}}
  function run(j={}){
    protect(sp,own,Object.assign(j,{work:10}),before,true,true)
    return j
  }
  assert.equal(run({due:'rc'}).yieldJob,undefined)
  assert.equal(run({floor:true}).yieldJob,undefined)
  before.wartime={pause:true}
  assert.equal(run().yieldJob,undefined)
  before.wartime={}
  assert.equal(run().reserve,450)
  Memory.yieldState.start=40
  assert.equal(run().yieldJob,undefined)
  Memory.yieldState.start=0
  Memory.yieldState.paid=90
  assert.equal(run().yieldJob,undefined)
})
test('only actual controller pickups are counted, separately from mine pickups',()=>{
  const fs=require('node:fs'),path=require('node:path')
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'yield-')),out=path.join(dir,'report')
  try{
    const m=require('./home-trace.cjs').recorder({home:{mines:[[2,2]],ctrl:[20,20]}},8000,1,out,true)
    const pile={room:'home',x:21,y:24}
    m.pick(pile,100,100,8001,'u','id')
    m.pick(pile,100,72,8001,'c','id')
    m.pick({...pile,x:2,y:3},36,0,8001,'c','id')
    m.room('home',8001)
    const a=JSON.parse(fs.readFileSync(out))
    assert.deepEqual(a.reload,[[8001,'c','id',28]])
    assert.deepEqual(a.picks,{mine:36,ctrl:28,other:0})
  }finally{
    if(fs.existsSync(out))fs.unlinkSync(out)
    fs.rmdirSync(dir)
  }
})
test('same world, same original code twice, new modules only for interventions',()=>{
  const {r,job}=require('./pursuit.cjs').build(7,'Charter'),old=r.modules[job.seat]
  assert.equal(build(old,'Audit'),old)
  const dry=build(old,'Dry')
  const expr=dry.he_u18adaptive.split('\n').find(l=>l.includes('active.pos.isNearTo(p)')).split('=> ')[1].split(').sort')[0]
  const allowed=new Function('p','E','active','f','controller','return '+expr)
  const test=(nearSource,nearController,nearTruck=true)=>allowed({
    resourceType:'energy',pos:{isNearTo:()=>nearSource,inRangeTo:(_,n)=>nearController&&n===4}},
    'energy',{pos:{isNearTo:()=>nearTruck}},{},null)
  assert.equal(test(false,true),false)
  assert.equal(test(true,true),true)
  assert.equal(test(false,false),true)
  assert.equal(test(true,false,false),false)
  for(const a of arms){
    const m=build(old,a)
    if(a==='Base'||a==='Repeat')assert.equal(m,old)
    else assert(m.turnout&&!old.turnout&&m.he_u16scale.includes('j.yieldJob'))
  }
})
