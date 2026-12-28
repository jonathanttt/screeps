'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {roster,plan,summarize}=require('./picket.cjs')
function setup(){
  const mod={},Memory={}
  const source=fs.readFileSync(require.resolve('./picket-policy.js'),'utf8')
  new Function('module','Memory','MOVE','RANGED_ATTACK','HEAL','WORK','CLAIM','CARRY',source)(
    mod,Memory,'move','ranged_attack','heal','work','claim','carry')
  const team=[1,2,3].map(i=>({name:String(i),ticksToLive:500+i,hits:500,hitsMax:500,room:{name:'home'},
    memory:{target:'home'},getActiveBodyparts:()=>1}))
  const miner={store:{},getActiveBodyparts:k=>k==='work'?4:0}
  const book={field:{risk:0,enemy:0},home:{risk:0,enemy:0}}
  const sight=t=>mod.exports.mark(book.field,t,new Map([[miner,800]]))
  const decide=(t=1000,visible={},pivot=null,active=[])=>mod.exports.field(team,book,new Set(active),visible,pivot,t)
  return {Memory,team,miner,book,sight,decide,...mod.exports}
}
test('repeated economic sightings are required and a detachment keeps its real assignment',()=>{
  const {sight,decide,team,Memory,shot,miner}=setup()
  sight(965)
  assert(!decide())
  sight(995)
  const task=decide()
  assert.equal(task.dest,'field')
  assert.equal(task.unit.memory.target,'home')
  assert.equal(Memory.picket.audit.sent,1)
  task.unit.room.name='field'
  decide(1020)
  assert.equal(Memory.picket.audit.arrivals,1)
  shot(task.unit,miner,new Map([[miner,800]]))
  assert.equal(Memory.picket.audit.economic,1)
  assert(!decide(1121))
  assert.equal(Memory.picket.last.why,'empty')
  assert(team.every(c=>c.memory.target==='home'))
})
test('never redirect a lone guard, defend an exposed route and decline armed or active targets',()=>{
  const {sight,decide,team,book}=setup()
  sight(965);sight(995)
  assert(!decide(1000,{},null,['field']))
  assert(!decide(1000,{},'home'))
  assert(!decide(1000,{field:{clients:[1]}}))
  book.field.risk=990;book.field.enemy=3
  assert(!decide())
  book.field.risk=0
  assert(decide())
  book.home.risk=1000
  assert(!decide(1001,{home:{clients:[1]}}))
  const s=setup()
  s.sight(965);s.sight(995)
  s.team.pop()
  assert(!s.decide())
})
test('Picket and Corsair retain their respective controls outside the field orders',()=>{
  const jobs=plan()
  assert.deepEqual(jobs,require('./picket-lock.json'))
  const {Civil,Crown,Picket,Corsair}=roster()
  for(const [old,v] of [[Civil,Picket],[Crown,Corsair]]){
    new Function(v.m.block)
    for(const key of Object.keys(old.m))if(key!=='block')assert.equal(v.m[key],old.m[key])
  }
  const rows=jobs.flatMap(j=>j.versions.map((version,k)=>({version,seed:j.seed,seat:j.roles[k],growth:k+1,
    tail:k+1,survival:-5,delivered:100,enemyLoss:50,military:100,picketAudit:{arrivals:1}})))
  assert.deepEqual(summarize(rows).repeat,[])
  for(const r of rows)if(r.version==='Corsair')r.picketAudit.economic=2
  assert.deepEqual(summarize(rows).byTwenty,['Corsair'])
})
