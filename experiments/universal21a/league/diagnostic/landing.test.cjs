'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {rivals,tracker,challenger}=require('./landing.cjs')
const enter=require('./landing-policy')
test('fleet windows include both adjacent periods and keep the earliest tie',()=>{
 const {window}=require('./fleet-review.cjs')
 const rows=Array.from({length:150},(_,i)=>({cars:i>=45&&i<=46?23:3,tick:(i+1)*50,del:10*i,
   born:i,paid:100*i,military:10*i,removals:0,spawn:i*200}))
 const x=window(rows)
 assert.equal(x.loss,20)
 assert.deepEqual(x.steps.map(s=>s.from),[800,2300,3800])
 assert.equal(x.steps[1].del,300)
 assert.equal(x.steps[1].born,30)
})
test('only the unload route changes. The growth leader and runner up are chosen from actual opponents',()=>{
 const life=require('./lifeline.cjs').roster().Lifeline
 const variant=challenger(life)
 assert.notEqual(variant.id,life.id)
 const keys=Object.keys(variant.m).filter(k=>variant.m[k]!==life.m[k])
 assert.deepEqual(keys.sort(),['he_u18remote','landing','u18remote'])
 for(const k of keys)new Function(variant.m[k])
 const table=['C','Eight','Dividend'].map((version,i)=>({version,growth:[2,1,2][i],tail:i}))
 assert.deepEqual(rivals([{table},{table}]),['Dividend','C'])
})
test('coordinate live inward steps, avoid congestion and yield to home defense',()=>{
 Object.assign(global,{Game:{time:3},RESOURCE_ENERGY:'energy',LOOK_CREEPS:'creep',LOOK_STRUCTURES:'structure',
   FIND_HOSTILE_CREEPS:5,ATTACK:'attack',RANGED_ATTACK:'ranged',STRUCTURE_ROAD:'road',OK:0,
   TERRAIN_MASK_WALL:1,TERRAIN_MASK_SWAMP:2})
 const room={name:'W2N2',find:()=>[],controller:{pos:{getRangeTo:()=>10}},
   getTerrain:()=>({get:()=>0}),lookForAt:(kind,x,y)=>kind==='creep'&&y===25?[{}]:[]}
 const sp={room,pos:room.controller.pos},moves=[]
 const car=()=>({room,memory:{role:'rc',returning:true,_move:'old'},pos:{x:0,y:25,isNearTo:()=>false,getDirectionTo:(x,y)=>[x,y]},
   store:{energy:200},move:step=>{moves.push(step);return 0}})
 const c=car()
 assert.equal(enter(c,sp,()=>false),true)
 assert.equal(c.memory._move,undefined)
 assert.equal(enter(car(),sp,()=>false),true)
 assert.deepEqual(moves,[[1,24],[1,26]])
 assert.equal(enter(car(),sp,()=>false),false)
 Game.time++
 room.find=()=>[{getActiveBodyparts:()=>1}]
 assert.equal(enter(car(),sp,()=>false),false)
 room.find=()=>[]
 assert.equal(enter({...car(),fatigue:2},sp,()=>false),false)
 room.getTerrain=()=>({get:(x,y)=>x>1?1:0})
 assert.equal(enter(car(),sp,()=>false),false)
})
test('a real bent entrance is distinct from a sealed pocket and a path along the edge',()=>{
  global.TERRAIN_MASK_WALL=1
  const depth=require('./bend-policy.js')
  const {r,job}=require('./pursuit.cjs').build(7,'Long')
  const map=r.world.terrain[r.world.rooms.indexOf(job.home)]
  assert.equal(depth({get:(x,y)=>Number(map[y*50+x])},1,35),2)
  assert.equal(depth({get:(x,y)=>Number(map[y*50+x])},1,36),3)
  assert.equal(depth({get:(x,y)=>x===1?0:1},1,35),0)
  const sealed=new Set(['1,35','0,34','1,33','2,32'])
  assert.equal(depth({get:(x,y)=>sealed.has(x+','+y)?0:1},1,35),0)
  const {patch}=require('./convert-build.cjs'),m=r.modules[job.seat]
  const a=patch(m,'Gate'),b=patch(m,'Bend')
  assert.deepEqual(Object.keys(a).filter(k=>a[k]!==b[k]),['landing'])
  assert(b.landing.includes('FIND_HOSTILE_CREEPS'))
  assert.equal(b.gate,a.gate)
  const clear=patch(m,'Clear')
  assert.deepEqual(clear,patch(m,'ClearLong'))
  assert.deepEqual(Object.keys(m).filter(k=>m[k]!==clear[k]).sort(),['he_u18remote','u18remote'])
  for(const key of ['he_u18remote','u18remote']){
    const diff=clear[key].split('\n').filter((l,i)=>l!==m[key].split('\n')[i])
    assert.equal(diff.length,1)
    assert.match(diff[0],/Math.min.*<4/)
  }
})
test('a loaded loop is attributed to one truck and the correct absolute hold marker',()=>{
 const watch=tracker(),edgeWatch={seat:0,...require('./edge-watch.cjs').watch()}
 const truck={role:'rc',returning:true,heldAt:8005}
 const ctx={result:{rooms:['a','b'],players:[{room:0}]},mem:[{creeps:{truck}}],edgeWatch,
    owner:()=>0,switchI:{league:[{},{},{},{}]}}
 for(let k=1;k<=50;k++){
    const inbound=[2,4,6,10].includes(k)
    watch({...ctx,tick:k,gameTime:8000+k,all:[{name:'truck',_id:'1',type:'creep',store:{energy:200},
      x:inbound?0:49,y:25,room:inbound?'a':'b'}]})
 }
 const e=edgeWatch.report()
 assert.deepEqual([e.units,e.observed,e.longest,e.repeat,e.held,e.returning,e.mostByOne],[1,4,3,2,1,4,4])
 assert.equal(ctx.switchI.league[0].landing.bounces,e.observed)
 assert.deepEqual(e.tiles,[['0,25',4]])
})
test('resumed games match absolute movement intents but timestamp relative first actions',()=>{
 const watch=tracker()
 const ctx={result:{rooms:['a','b'],players:[{room:0}]},mem:[{creeps:{truck:{role:'rc',steppedAt:8003}}}],
    owner:()=>0,switchI:{league:[{},{},{},{}]}}
 for(let k=1;k<=50;k++){
    watch({...ctx,tick:k,gameTime:8000+k,all:[{name:'truck',_id:'1',type:'creep',store:{energy:200},
      x:k===1?49:k===2?0:1,y:25,room:k===1?'b':'a'}]})
 }
 const s=ctx.switchI.league[0].landing
 assert.deepEqual([s.first,s.entries,s.moves,s.cleared],[3,1,1,1])
})
test('a loaded reversal one tick later is distinct from unrelated and late outbound energy',()=>{
 const watch=tracker()
 const ctx={result:{rooms:['a','b'],players:[{room:0}]},mem:[{creeps:{truck:{role:'rc'},scout:{role:'scout'}}}],
    owner:()=>0,switchI:{league:[{},{},{},{}]}}
 const frame=(tick,inside,qty)=>watch({...ctx,tick,all:['truck','scout'].map(name=>({name,_id:name,room:inside?'a':'b',
   type:'creep',store:{energy:qty},x:inside?0:49,y:25}))})
 frame(1,false,100);frame(2,true,100);frame(3,false,80);frame(4,true,80);frame(5,true,80);frame(6,false,80)
 frame(7,true,80);frame(8,false,0)
 for(let k=9;k<=50;k++)frame(k,false,0)
 assert.deepEqual(ctx.switchI.league[0].landing,{entries:3,cargo:260,bounces:1,back:80,firstBack:3,first:null,moves:0,cleared:0})
})
