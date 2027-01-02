'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {sample,summarize}=require('./trip-meter.cjs')
const {create,observer}=require('./trip-trace.cjs')
const {group,tasks}=require('./route-report.cjs')
const keep=require('./route-policy.js')
const dir=()=>fs.mkdtempSync(path.join(os.tmpdir(),'route-test-'))
test('private engine observer attaches without changing the installed processor',t=>{
  const root=dir(),file=path.join(root,'queue.cjs')
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const installed=require.resolve('@screeps/engine/dist/processor.js')
  const body=fs.readFileSync(installed,'utf8')
  fs.writeFileSync(file,body.replace(/^#!.*\n/,''))
  create('A').attach(file,root,{rooms:['A'],coords:[[[1,2]]],controllers:[[2,3]]},[{room:0}],10,3)
  const s=fs.readFileSync(file,'utf8')
  for(const k of ['before','intent','room'])assert.equal(s.split('tripTrace.'+k+'(').length,2)
  assert.equal(fs.readFileSync(installed,'utf8'),body)
})
test('fatigue and requested movement align to the start of a tick',t=>{
  const root=dir(),dest=path.join(root,'moves.json')
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const m=sample('A',0,c=>c.user,[[4,2]],[20,20]),record=observer('A',10,5,dest)
  const base={type:'spawn',room:'A',x:12,y:11,user:0}
  const c={type:'creep',user:0,_id:'x',name:'X',body:[{type:'carry'}],room:'A',x:3,y:2,store:{energy:10}}
  const mem=[{creeps:{X:{role:'c'}}}]
  for(let i=0;i<=5;i++){
    if(i===3)c.x++
    if(i===4)c.store.energy=0
    c.fatigue=i===0?2:0
    m.step(i,[base,c,{...c,user:1,_id:'z'}],mem)
    if(i===5)break
    record.before(c,11+i)
    record.intent(c,i<3?{move:{direction:3}}:{},11+i)
    record.room('A',11+i)
  }
  const a=m.finish(JSON.parse(fs.readFileSync(dest)))
  assert.equal(a.covered,5)
  assert.deepEqual(a.all.loaded,{steps:1,tired:1,denied:1,idle:1})
  assert.equal(a.all.cargoDecrease,10)
  assert.equal(a.all.empty.idle,1)
  assert.equal(a.vehicles,1)
})
test('split unloading counts once and leaving the room breaks the cycle',()=>{
  const states=[10,0,0,30,20,0,0,20,0].map((e,i)=>({e,t:i+(i>=7?1:0),p:[i,1],dock:i===3,refill:i===4}))
  const r=summarize([states],[[2,2]],[6,1],[22,22])
  assert.equal(r.loops.length,1)
  assert.equal(r.all.diverted,1)
  assert.equal(r.all.cargoDecrease,60)
  assert.deepEqual(group(r.loops).all,{n:1,ticks:4,empty:2,loaded:2,over:0,cargo:30})
  assert.equal(group([]).all.ticks,null)
})
test('only defer a late diversion with nearby loaded backup and no urgent order',t=>{
  const base={},ctrl={},room={controller:{level:3},energyAvailable:200}
  const tr={memory:{dock:0},pos:{inRangeTo:x=>x===ctrl}}
  const other={memory:{out:true},store:{energy:10},pos:{inRangeTo:x=>x===base},room}
  const j={},s={decision:{mode:'expand'}}
  Object.assign(global,{Game:{time:1},Memory:{v21i:{j},v13eStatus:s},RESOURCE_ENERGY:'energy'})
  t.after(()=>{delete global.Game;delete global.Memory;delete global.RESOURCE_ENERGY})
  const go=war=>keep(tr,{room},base,ctrl,[tr,other],war)
  assert.equal(go(),true)
  for(const [obj,key,x] of [[j,'floor',1],[j,'hold',true],[tr.memory,'refill','target'],[s,'risk',{power:2}]]){
    obj[key]=x;assert.equal(go(),false);delete obj[key]
  }
  assert.equal(go({restart:true}),false)
  other.store.energy=0
  assert.equal(go(),false)
  assert.equal(Memory.routePass.declines,1)
})
test('two controls match archived code and Keep changes only dispatch and its helper',()=>{
  const {build,routes}=require('./route-build.cjs'),{hash}=require('../four/map.cjs')
  for(const index of [5,7]){
    const {job,r}=require('./pursuit.cjs').build(index,'Long')
    const [a,b,k]=routes.map(arm=>build(r.modules[job.seat],arm))
    assert.equal(hash(a),require('./sortie-results.json').find(g=>g.index===index).rows[0].code)
    assert.equal(hash(b),hash(a))
    assert.deepEqual(Object.keys(k).filter(n=>k[n]!==a[n]).sort(),['he_u18adaptive','keep','u18adaptive'])
    assert.equal(tasks(index,routes).length,3)
  }
})
