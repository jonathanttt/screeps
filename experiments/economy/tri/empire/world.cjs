'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const read=k=>fs.readFileSync(path.join(__dirname,k+'.js'),'utf8').replaceAll('\r\n','\n')
function prepare(seed) {
 const g=require('../world.cjs').prepare(seed,'avoid')
 for(const [i,m] of g.modules.entries()){
   const p=g.players[i]
   p.policy=['conquer','economy','avoid'][i]
   m.plan='module.exports='+JSON.stringify(p)
   m.flow=read('v10/flow');m.hub=read('v10/hub');m.campaign=read('campaign')
   function patch(key,a,b){
     assert.equal(m[key].split(a).length,2,'Source drift: '+a)
     m[key]=m[key].replace(a,()=>b)
   }
   // V10 "both" generalized from two remote sources to every surveyed route.
   patch('transit','  return c.moveTo(target,{range,maxRooms:',"  if(require('flow').steer(c,target,range,light))return\n  return c.moveTo(target,{range,maxRooms:")
   patch('adaptive','const E = RESOURCE_ENERGY',`const hub=require('hub')
const hubs=P.routes.map((r,i)=>i>=2&&i<14?hub.station(r,P.terrain[0]):null)
const E = RESOURCE_ENERGY`)
   patch('adaptive','miners=[], trucks=[]','miners=[]; let trucks=[]')
   patch('adaptive','  const piles=sp.room.find',`  trucks=hub.relay(trucks,hubs,names[0])
  const piles=sp.room.find`)
   patch('scout',"P.policy==='rush'&&central(f)?95:0","P.policy==='conquer'&&central(f)?62:0")
   patch('scout','known[j]={seen:t','known[j]={traffic:room.find(FIND_HOSTILE_CREEPS).filter(c=>c.getActiveBodyparts(CARRY)||c.getActiveBodyparts(WORK)).length,seen:t')
   patch('scout','return v&&!v.blocked','return v&&!v.owner&&!v.blocked')
   patch('scout','const capacity=sp.room.controller.level>=4?5:',`const cap=P.policy==='conquer'?(crew.length>=58?7:crew.length>=44?6:5):5
 const capacity=sp.room.controller.level>=4?cap:`)
   patch('scout','state.fields.includes(f)?12:0',"state.fields.includes(f)?(P.policy==='conquer'?36:12):0")
   patch('infra','const contest=invest','const renew=invest')
   patch('infra','const battery=extensions.find',`const mission=require('campaign').run(sp,crew,extensions.length)
  const contest=!!mission||renew
  const battery=extensions.find`)
   patch('infra','const charge=contest&&battery','const charge=(mission?mission.body.includes(CLAIM):renew)&&battery')
   patch('infra','if(contest&&!battery)',`if(mission&&!charge)return mission
  if(renew&&!mission&&!battery)`)
   for(const code of Object.values(m))new Function(code)
 }
 return g
}
module.exports={prepare}
