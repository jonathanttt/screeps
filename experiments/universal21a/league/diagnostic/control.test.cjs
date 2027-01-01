'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {arms,patch,init}=require('./control-plan.cjs')
const {quote,book,guard}=require('./control-policy.js')
const {metrics,summarize}=require('./control-report.cjs')
const {create}=require('./control-meter.cjs')
const line={id:'ore',cycle:100,capacity:500,miners:1,work:3,rival:3}
test('only buy a reservation with net gain, existing workers and enough bandwidth',()=>{
  assert.equal(quote([{...line,rival:0}],40),undefined)
  const v=quote([line],40)
  assert.equal(v.lift,752)
  assert.equal(v.blocked,250)
  assert.equal(v.gain,v.lift+v.blocked-650)
  // Pool fractional returns from both sources before rounding once.
  assert.equal(quote([line,{...line,id:'other'}],40).gain,1355)
  for(const change of [{miners:0},{capacity:100},{cycle:250},{rival:0},{work:1}]){
    assert.equal(quote([{...line,...change}],40),undefined)
  }
})
test('default branches share modules and claim and guard switches are orthogonal',()=>{
  const m=patch(require('./harbor.cjs').roster().Harbor.m)
  for(const k of ['u18remote','he_u18remote','block','control'])new Function('module','require',m[k])
  assert.deepEqual(init('Repeat'),init('Base'))
  assert.deepEqual(arms.map(a=>[init(a).claim,init(a).guard]),[[false,false],[false,false],[true,false],[false,true],[true,true]])
})
function globals(t,mode){
  const values={Memory:{control:init(mode)},FIND_HOSTILE_CREEPS:1,CLAIM:'claim',WORK:'work',MOVE:'move',RANGED_ATTACK:'ranged_attack'}
  for(const [k,v] of Object.entries(values)){
    const prev=global[k]
    global[k]=v
    t.after(()=>{if(prev===undefined)delete global[k];else global[k]=prev})
  }
}
const info={source:{x:1,y:4},ctrl:{cost:40},last:995,paid:1700,back:4200}
const enemy={getActiveBodyparts:k=>k==='work'?3:0,pos:{inRangeTo:(x,y,r)=>r===1&&x===1&&y===4}}
test('control bid counts a worker next to the source and respects current holders and cooldown',t=>{
  globals(t,'Claim')
  const run=(changes={},team=[])=>{
    const bids=[]
    book({name:'x',room:{find:()=>[enemy]},info:{...info,...changes},team,now:1000,all:[{d:line,source:{id:'ore',x:1,y:4}}],guard:2,power:0,bids})
    return bids
  }
  assert.equal(run()[0].charge,650)
  assert.equal(run({},[{memory:{role:'rv'},spawning:true}]).length,0)
  for(const x of [{last:400},{foreign:true},{reserved:1},{brake:1020},{until:2000},{paid:6000}])assert.equal(run(x).length,0)
  Memory.control.rest={x:1100}
  assert.equal(run().length,0)
})
test('an active rescue takes precedence over an offensive rotation',t=>{
  globals(t,'Guard')
  const make=name=>({name,ticksToLive:500,room:{name:'safe'},hits:500,hitsMax:500,memory:{target:'safe'},getActiveBodyparts:()=>1})
  const team=[make('first'),make('second')],client={memory:{role:'rm'}}
  const visible={other:{clients:[client],enemies:[enemy]},safe:{clients:[client],enemies:[{power:2}]}}
  const run=pivot=>guard(team,visible,{other:info},pivot,1000,c=>c.power||0+(c.memory?2:0))
  assert.equal(run(null),undefined)
  visible.safe.enemies=[]
  assert.equal(run('risk'),undefined)
  assert.equal(run(null),team[0])
  assert.equal(team[0].memory.target,'other')
  assert.equal(team[1].memory.target,'safe')
  assert.equal(run(null),team[0])
  assert.equal(Memory.control.moves,1)
})
test('presence, two manned sources and shared ore are different room-tick metrics',()=>{
  const mm=create(['home','away'],[{room:0}],x=>x.user,{EVENT_HARVEST:1},0)
  const mem=[{creeps:{a:{role:'rm'},b:{role:'rm'}},v13e:{outposts:{rooms:{away:{back:100}}}}},{creeps:{x:{role:'rm'}}}]
  const ore=(id,x)=>({_id:id,x,y:2,type:'source',room:'away'})
  const miner=(name,user,x)=>({...ore(name,x),name,type:'creep',user})
  const all=[ore('A',5),ore('B',30),miner('x',1,6),miner('a',0,2)]
  mm(0,all,[],mem)
  const r=mm(1,all,[],mem).away
  assert.equal(r.present,1)
  assert.equal(r.near,0)
  all[3].x=4
  all.push(miner('b',0,31))
  mem[0].v13e.outposts.rooms.away.back+=150
  mm(2,all,[null,JSON.stringify([{objectId:'a',event:1,data:{amount:6}}])],mem)
  assert.deepEqual([r.present,r.near,r.double,r.mixed,r.mine,r.credited],[2,1,1,1,6,150])
})
test('shortlist needs movement beyond baseline noise, consistency by map and an actual action',()=>{
  const sample=(seed,n)=>({seed,home:'x',paths:arms.map((arm,i)=>({arm,frames:[{...metrics(()=>0),
    net:[110,90,140,150,n][i],lead:i>=2?25:0,moves:i>=3?2:0,paid:i===2?1:0}]}))})
  const a=sample(1,190),b=sample(2,160)
  assert.deepEqual(summarize([a,b]).effects.map(x=>x.pass),[true,true,false])
  b.paths[2].frames[0].net=99
  assert.equal(summarize([a,b]).effects[0].pass,false)
  b.paths[2].frames[0].net=100.1
  assert.equal(summarize([a,b]).effects[0].pass,true)
  a.paths[2].frames[0].net=115
  assert.equal(summarize([a,b]).effects[0].pass,false)
})
