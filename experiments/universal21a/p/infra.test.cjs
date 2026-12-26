'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const {apply}=require('./infra.cjs')
const n=require('../o/match.cjs').match(69525677,0)
const m=apply(n.modules[n.candidate])
function village(){
 const home='E1S1',name='E1S2',Memory={},Game={time:600,rooms:{},creeps:{}}
 const sites=[],room=(name,my)=>Game.rooms[name]={name,controller:{my,level:4},energyCapacityAvailable:800,
  getTerrain:()=>({get:()=>2}),find:()=>[],lookForAt:()=>[],createConstructionSite:(x,y,type)=>{sites.push({name,x,y,type});return 0}}
 const sp={room:room(home,true)},area=room(name,false)
 const sandbox={Game,Memory,module:{exports:{}},MOVE:'move',OK:0,BODYPART_COST:{work:100},RESOURCE_ENERGY:'energy',
  TERRAIN_MASK_SWAMP:2,FIND_MY_CONSTRUCTION_SITES:11,LOOK_STRUCTURES:12,LOOK_CONSTRUCTION_SITES:13,STRUCTURE_ROAD:'road'}
 vm.runInNewContext(m.pInfra,sandbox)
 const tools=sandbox.module.exports
 const truck={room:area,pos:{x:14,y:11},memory:{role:'rc'},fatigue:48,getActiveBodyparts:()=>6,body:[],ticksToLive:1000,store:{energy:300}}
 const miner={room:area,pos:{inRangeTo:()=>true},memory:{role:'rm'},store:{energy:25},ticksToLive:1100,body:Array(5).fill({type:'work'})}
 const ctx={sp,name,room:area,team:[truck,miner],all:[{d:{work:5,cycle:40,capacity:300}}],info:{cycle:40,back:3000},now:600,guard:0,power:0,n:{}}
 return {ctx,tools,Game,Memory,truck,miner,sites}
}
test('O modules remain unchanged, only P consults investment funding',()=>{
 for(const k of ['u18remote','he_u18remote','block']){
  assert(!n.modules[n.candidate][k].includes('pInfra'))
  assert(m[k].includes('pInfra'))
  new vm.Script(m[k])
 }
})
test('observe four separate loaded swamp crossings before paying for one road',()=>{
 const {ctx,tools,truck,sites}=village()
 for(let i=0;i<30;i++)assert.equal(tools.quote(ctx).roadCost,0)
 for(let i=0;i<3;i++){
  truck.pos.x=15;truck.fatigue=0;tools.quote(ctx)
  truck.pos.x=14;truck.fatigue=48;ctx.now+=40;tools.quote(ctx)
 }
 const offer=tools.quote(ctx)
 assert.equal(offer.roadCost,1500);assert(offer.roadGain>offer.roadCost)
 assert.equal(offer.savedCycle,4)
 tools.enact({...ctx,road:true})
 tools.enact({...ctx,road:true})
 assert.deepEqual(sites,[{name:ctx.name,x:14,y:11,type:'road'}])
 assert.equal(ctx.n.infra.roadSites,1)
 assert.equal(tools.quote(ctx).roadCost,0)
})
test('an unfatigued route never gets a road, exposed miners can sponsor a guard',()=>{
 const {ctx,tools,truck,Memory}=village()
 truck.fatigue=0
 for(let i=0;i<15;i++){truck.pos.x=10+i%2;assert.equal(tools.quote(ctx).roadCost,0)}
 assert.equal(tools.quote(ctx).escortCost,0)
 ctx.power=2
 const offer=tools.quote(ctx)
 assert.equal(offer.escortCost,720);assert(offer.escortGain>offer.escortCost)
 tools.enact({...ctx,escort:true})
 assert.equal(Memory.pInfra.requests[ctx.name].cost,720)
 assert.equal(ctx.n.infra.escortSpend,0)
 tools.purchased(ctx.name,720);tools.purchased(ctx.name,720);tools.stats(ctx.n)
 assert.equal(ctx.n.infra.escortSpend,720);assert.equal(ctx.n.infra.escortCount,1)
})
test('only a full miner within range builds a road',()=>{
 const {miner,tools}=village()
 miner.room.find=()=>[{structureType:'road'}]
 let spent=0;miner.build=()=>{spent++;return 0}
 miner.store.getFreeCapacity=()=>5;assert.equal(tools.pave(miner),false)
 miner.store.getFreeCapacity=()=>0;assert(tools.pave(miner));assert.equal(spent,1)
})
