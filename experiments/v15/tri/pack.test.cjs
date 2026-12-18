'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {sha}=require('../../v13/pack.cjs')
const {prepare}=require('./adapter.cjs')
const {readRaw,compact,trace,rows,worldCheck,frameCheck,checkFrames,summary,validate}=require('./pack.cjs')
const plans={single:prepare('single'),expand:prepare('expand')}

// A small constructed ledger exercises data checks, never fed to the CLI.
function fixture(variant='expand'){
  const g=plans[variant],players=g.players.map((p,i)=>({
    name:['West','East','North'][i],room:p.order[0],spawn:p.spawn,policy:p.policy,targets:p.targets,
    milestones:{gcl2:1}
  }))
  const frames=[]
  for(const tick of [1,50,100,150,200,250,300,350,400,450,500]){
    const rooms=g.world.rooms.map((_,j)=>{
      const city=players.findIndex(p=>p.room===j)
      return {city,rcl:city>=0?1:0,progress:0,holder:-1,sources:[100,100],structures:[],dots:[]}
    })
    const scores=players.map(()=>({
      tick,rcl:1,progress:0,gcl:2,cities:1,sites:0,citySpawns:0,cityBirths:0,
      harvested:0,upgrades:0,alive:0,bank:300,spent:0,carried:0,remoteHarvest:0,
      byRoom:Array(9).fill(0),outside:0,returned:0,trips:0,extensions:0,stored:0,warehouse:0,
      build:0,repair:0,reserveTicks:0,reserveEvents:0,attacks:0,damage:0,wounds:0,assaults:0,
      armyCost:0,expansionCost:0,guards:0,cityUpgrades:0,cityHarvest:0,cityBank:0,fields:0,
      skirmish:Array(9).fill(0)
    }))
    Object.assign(scores[1],{alert:false,mask:0,phase:null})
    frames.push({tick,scores,rooms,contest:Array(9).fill(null)})
  }
  const r={...g.world,players,frames,frameCount:frames.length,limit:500,end:500,
    version:'V15 triad',seed:11989,variant,initialGcl:1000000,mode:'empire',engine:'4.3.4',
    processor:'4.4.3',width:2,verified:true,sourceHash:'0'.repeat(64),contest:frames.at(-1).contest,
    moduleHashes:g.modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,s])=>[k,sha(s)])))}
  for(const [i,p] of players.entries())p.stats=structuredClone(frames.at(-1).scores[i])
  r.trace=trace(frames)
  return r
}
test('world is shared, module digests differ and a smoke test cannot pass for a full result',()=>{
  const a=fixture('single'),b=fixture('expand')
  const left=worldCheck(a,'single'),right=worldCheck(b,'expand')
  assert.equal(left.worldHash,right.worldHash)
  assert.notEqual(left.moduleHash,right.moduleHash)
  checkFrames(a,500)
  assert.throws(()=>validate(a,'single'))
  b.moduleHashes[1].cityPlan=a.moduleHashes[1].cityPlan
  assert.throws(()=>worldCheck(b,'expand'))
})
test('source trace sorts only a copy of the names and compact roles are unambiguous',()=>{
  const r=fixture(),d=r.frames[0].rooms[0].dots
  for(const name of ['surveyor-1','rc2','rm3','w1','c0','m1','q-1','guard-2','settler-3','envoy-4'])
    d.push([name,12,8,4,0])
  const before=trace(r.frames)
  assert.equal(d[0][0],'surveyor-1')
  d.reverse()
  assert.equal(trace(r.frames),before)
  d.reverse()
  d[0][3]++
  assert.notEqual(trace(r.frames),before)
  compact(r)
  assert.deepEqual(d.map(a=>a[0]),[0,1,2,3,4,5,6,7,8,9])
})
test('missing milestones stay empty, with exactly three records per full interval',()=>{
  const r=fixture('single')
  assert.deepEqual(rows(r).map(x=>[x.tick,x.player]),[[500,'West'],[500,'East'],[500,'North']])
  const s=summary(r,1)
  for(const key of ['rcl5','claim','online','localBirth','cityRoom','cityRcl'])assert.equal(s[key],null)
  assert.equal(s.stock30,300)
  r.players[1].milestones.online=100
  assert.throws(()=>checkFrames(r,500))
})
test('home stock, local colony energy, construction, births and GCL are checked separately',()=>{
  const r=fixture(),f=r.frames.at(-1),p=r.players[1],s=f.scores[1]
  const main=f.rooms[8],city=f.rooms[7]
  Object.assign(city,{city:1,rcl:2,progress:10,structures:[[19,31,'city',1,148]],dots:[[8,1,1,25,1]]})
  Object.assign(main,{rcl:4,progress:100,structures:[[24,29,'storage',1,1100],[19,30,'extension',1,12]]})
  Object.assign(s,{rcl:4,progress:100,cities:2,cityBank:148,warehouse:1100,stored:12,extensions:1,
    bank:10,alive:1,outside:1,carried:25,upgrades:180510,cityUpgrades:210,harvested:220000,
    remoteHarvest:19000,cityHarvest:18000,citySpawns:1,cityBirths:1,citySpent:300,cityBuild:15000,
    build:15000,spent:4800,expansionCost:1800})
  s.byRoom[7]=19000
  Object.assign(p.milestones,{claim7:500,online7:500,second:500,online:500,localBirth:500})
  const report=summary(r,1)
  assert.equal(report.stock30,10+12+1100+148+25)
  assert.equal(report.mainUp,180300)
  assert.equal(report.cityUp,210)
  assert.equal(report.cityRoom,'W2N1')
  assert.equal(report.cityRcl,2)
  frameCheck(r,f,r.frames.at(-2))
  for(const k of ['warehouse','stored','cityBank','carried','cities','citySpent','cityUpgrades','gcl','alive']){
    s[k]++
    assert.throws(()=>frameCheck(r,f,r.frames.at(-2)),k)
    s[k]--
  }
  r.variant='single'
  assert.throws(()=>frameCheck(r,f))
})
test('a guard belongs only to the aggressor, and damage must match wounds and room totals',()=>{
  const r=fixture(),f=r.frames.at(-1),[west,east]=f.scores
  Object.assign(west,{damage:60,attacks:1,guards:1,alive:1,outside:1,armyCost:260,spent:260})
  f.rooms[7].dots.push([7,4,5,0,0])
  west.skirmish[7]=60
  assert.throws(()=>frameCheck(r,f),/Combat ledger/)
  east.wounds=60
  frameCheck(r,f)
  west.skirmish[7]++
  assert.throws(()=>frameCheck(r,f))
})
test('repeated timestamps and lost 50-tick samples cannot be packed',()=>{
  const r=fixture()
  r.frames[2].tick=50
  assert.throws(()=>checkFrames(r,500))
  r.frames.splice(2,1)
  r.frameCount--
  assert.throws(()=>checkFrames(r,500),/Missing T100/)
})
for(const variant of ['single','expand']){
  const dir=path.resolve(__dirname,'../runs/check-tri-'+variant)
  if(fs.existsSync(path.join(dir,'result.json')))test('read-only engine smoke trace '+variant,()=>{
    const r=readRaw(dir)
    worldCheck(r,variant)
    checkFrames(r,200)
  })
}
