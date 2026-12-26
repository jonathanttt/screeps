'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const {apply}=require('./combat.cjs')
function simulation(side='candidate'){
 const home='W3N1',north='W3N2',east='W2N1',other='W2N2'
 const exits={[home]:[north,east],[north]:[home,other],[east]:[home,other]}
 const Game={time:600,rooms:{},map:{describeExits:n=>exits[n]||[]}}
 const Memory={v13e:{},v13eStatus:{remote:{activeN:[],target:null}}}
 const jobs=[],bids=[],moves=[],shots=[]
 const room=(name,foes=[],controller={})=>Game.rooms[name]={name,controller,find:()=>foes}
 const local=room(home)
 const sp={room:local,spawnCreep(body,name,o){jobs.push({body:[...body],name,m:o.memory});return 0}}
 Object.assign(local,{energyAvailable:650,energyCapacityAvailable:650})
 const state={j:{},orders:[]}
 const sandbox=vm.createContext({Game,Memory,module:{exports:{}},OK:0,FIND_HOSTILE_CREEPS:1,FIND_SOURCES:2,
   MOVE:'m',CARRY:'c',WORK:'w',ATTACK:'a',RANGED_ATTACK:'r',CLAIM:'q',
   require:id=>{assert.equal(id,'leanBank');return {bid:cost=>bids.push(cost)}},
   RoomPosition:class{constructor(x,y,roomName){Object.assign(this,{x,y,roomName})}},
   PathFinder:{search:()=>({path:[{x:11,y:11}]})}})
 const m=apply({block:''},side)
 vm.runInContext(m.block,sandbox)
 const unit=(r,x,parts,role,extra={},username='red')=>{
  const c={room:r,store:{energy:0},owner:{username},hits:400,ticksToLive:500,getActiveBodyparts:p=>parts[p]||0,
    pos:{x,y:20,getRangeTo:c=>Math.abs(x-c.pos.x),findClosestByRange:()=>null,getDirectionTo:()=>2},
    rangedAttack:t=>{shots.push(t);return 0},move:d=>moves.push(d),moveTo:(t,o)=>moves.push({t,o})}
  if(role)c.memory={role,...extra}
  else Object.defineProperty(c,'memory',{get(){throw Error('enemy Memory is hidden')}})
  return c
 }
 const own=[unit(local,15,{w:3},'m'),unit(local,14,{c:4},'c')]
 const step=()=>sandbox.module.exports(sp,['W5N9'],['W9N9'],state,own)
 return {Game,Memory,state,own,sp,unit,step,room,home,north,east,other,local,jobs,moves,shots,bids}
}

test('module assembly does not change another seat or expose arena routes',()=>{
 const m={block:'old',main:'main'}
 for(const side of ['counter','candidate']){
  const actor=apply(m,side)
  assert.notEqual(m,actor)
  assert.equal(m.block,'old')
  assert.equal(actor.main,m.main)
  assert.doesNotMatch(actor.block,/[WE]\d+[NS]\d+/)
  new vm.Script(actor.block)
 }
 assert.throws(()=>apply(m,'other'))
})

test('only reachable exits are surveyed, a newly discovered owned room closes immediately',()=>{
 const w=simulation()
 w.Game.time=239;w.step();assert.equal(w.jobs.length,0)
 w.Game.time=240;w.step()
 assert.equal(w.jobs[0].m.target,w.north)
 assert.equal(w.jobs[0].m.role,'recon')
 assert.equal(w.state.orders[0].cost,50)
 const r=w.room(w.north,[w.unit(null,12,{w:5})],{owner:{username:'enemy'}})
 const scout=w.unit(r,3,{m:1},'recon',w.jobs[0].m)
 w.own.push(scout);w.Game.time++;w.step()
 assert.equal(scout.memory.target,w.east)
 assert(w.Memory.counterRooms[w.north].closed)
 assert(!w.Memory.counterRooms['W9N9'])
 assert(w.jobs.every(j=>j.m.role==='recon'))
})

test('protect additional active routes before rich raids, using home guarantees and available cash',()=>{
 const w=simulation()
 w.Memory.v13eStatus.remote.activeN=[w.north]
 w.room(w.north,[w.unit(null,13,{r:2})])
 w.room(w.east,[w.unit(null,18,{w:5,c:5})])
 w.state.j.floor=true;w.step();assert.equal(w.jobs.length,0)
 w.state.j.floor=false;w.sp.room.energyAvailable=300;w.step();assert.equal(w.jobs.length,0)
 assert.deepEqual(w.bids,[600])
 w.sp.room.energyAvailable=650;w.step()
 assert.equal(w.jobs[0].m.target,w.north)
 assert.equal(w.jobs[0].m.v21i,'escort')
 assert.equal(w.state.orders[0].cost,600)
 assert.equal(w.state.counter.mode,'defend')
})

test('counter remembers an aggressor and strikes its other visible delivery lane; candidate does not inherit the grudge',()=>{
 for(const side of ['counter','candidate']){
  const w=simulation(side)
  const r=w.room(w.north,[w.unit(null,11,{r:2})])
  w.own.push(w.unit(r,10,{c:5},'rc',{remote:true}))
  w.state.j.floor=true;w.step()
  assert.equal(w.state.counter.signals,1)
  w.own.pop();delete w.Game.rooms[w.north];w.state.j.floor=false;w.Game.time+=120
  const truck=w.unit(null,11,{c:1})
  const lane=w.room(w.east,[truck])
  w.step()
  if(side==='counter'){
   assert.equal(w.state.counter.retaliation,true)
   assert.equal(w.jobs[0].m.v21i,'raid')
   assert.equal(w.jobs[0].m.target,w.east)
   w.own.push(w.unit(lane,10,{r:3},'intercept',w.jobs[0].m))
   w.Game.time++;w.step()
   assert.deepEqual(w.shots,[truck])
   assert.equal(w.state.counter.retaliatoryShots,1)
  }else{
   assert.equal(w.state.counter.retaliation,false)
   assert.equal(w.jobs[0].m.role,'recon')
  }
  w.Game.time+=500;w.step()
  assert.equal(w.state.counter.retaliation,false)
 }
})

test('retask before buying another guard and shoot the close melee threat before moving away',()=>{
 const w=simulation()
 const hostile=w.unit(null,11,{a:1})
 const exposed=w.room(w.north,[w.unit(null,10,{w:5}),hostile])
 const guard=w.unit(w.room(w.east),10,{r:2},'intercept',{block:true,target:w.east})
 w.own.push(guard,w.unit(exposed,10,{c:5},'rc',{remote:true}))
 w.step()
 assert.equal(guard.memory.target,w.north)
 assert.equal(w.state.counter.retasks,1)
 assert(!w.jobs.some(j=>j.m.v21i==='escort'))
 guard.room=exposed;w.Game.time++;w.step()
 assert.equal(w.shots[0],hostile)
 assert.equal(w.state.counter.retreats,1)
 assert.equal(w.state.counter.protected,1)
})

test('avoid safe modes and stale targets, no combat against invisible non-observed routes',()=>{
 const w=simulation('counter')
 w.room(w.north,[w.unit(null,10,{w:4})],{safeMode:300})
 w.room(w.east,[w.unit(null,10,{w:5})])
 w.step()
 assert.equal(w.jobs[0].m.target,w.east)
 delete w.Game.rooms[w.east]
 w.Game.time+=200;w.step()
 assert.equal(w.jobs[1].m.role,'recon')
 assert.equal(w.jobs[1].m.target,w.other)
})
