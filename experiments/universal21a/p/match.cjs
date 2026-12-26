'use strict'
const assert=require('node:assert/strict')
const base=require('../l/match.cjs'),{locked}=require('../k/block.cjs')
const {hash}=base
// No list of rival addresses, targets or deposits. Dispatch receives only
// observations available to this player in the current sandbox.
function intel(){
 const homes=[],contacts={}
 for(const r of Object.values(Game.rooms)){
  if(r.controller?.owner)homes.push(r.name)
  for(const c of r.find(FIND_HOSTILE_CREEPS)){
   const name=c.owner.username
   if(!contacts[name])contacts[name]=new Set()
   contacts[name].add(r.name)
  }
 }
 return [homes,Object.entries(contacts).map(([victim,set])=>({victim,places:[...set]}))]
}
function blind(src,room){
 const m={...src}
 const injected=/require\('iCampaign'\)\("I4",\[.*\]\)/g
 assert.equal(m.main.match(injected)?.length,1)
 m.main=m.main.replace(injected,"require('iCampaign')(\"I4\",...require('localSight')())")
 m.localSight="'use strict'\nmodule.exports="+intel.toString()
 m.iCampaign=m.iCampaign.replace('const best=options[0]','const best=options[0]||{seen:0}')
 for(const [k,v] of Object.entries(m))for(const name of v.match(/[WE]\d+[NS]\d+/g)||[])assert.equal(name,room,k+' leaked a room')
 return m
}
function match(seed,rotation,v='P'){
 assert.equal(v,'P')
 const r=base.match(seed,rotation,'L')
 const counter=r.players.findIndex(p=>p.version==='V18.C')
 for(const i of [r.candidate,counter]){
  const home=r.world.rooms[r.players[i].room]
  let modules=blind(r.modules[i],home)
  if(i===r.candidate)modules=require('./economy.cjs').apply(modules)
  modules=require('./combat.cjs').apply(modules,i===counter?'counter':'candidate')
  if(i===r.candidate)modules=require('./home.cjs').apply(modules)
  if(i===r.candidate)modules=require('./infra.cjs').apply(modules)
  for(const [k,code] of Object.entries(modules)){
   assert.equal(typeof code,'string')
   for(const name of code.match(/[WE]\d+[NS]\d+/g)||[])assert.equal(name,home,k+' contains preset room')
  }
  r.modules[i]=modules
  r.players[i].hash=hash(modules)
 }
 const m=r.modules[r.candidate]
 r.remoteHash=hash(locked.flatMap(k=>[m[k],m['he_'+k]]).concat(Object.values(m)))
 return r
}
module.exports={match,hash,blind,intel}
