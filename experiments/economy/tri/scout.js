'use strict'
const P=require('plan'),transit=require('transit')
const find=()=>Object.values(Game.creeps).find(c=>c.memory.scout)
const fields=Array.from({length:12},(_,n)=>n+2)
const central=f=>P.order[f>>1]===4
const bias=f=>P.costs[f]-(P.policy==='rush'&&central(f)?95:0)
exports.needed=crew=>!find()&&crew.some(c=>c.memory.role==='c'&&!c.spawning)
exports.observe=function(sp,crew,home){
 const me=sp.owner.username,t=Game.time
 const known=Memory.survey||(Memory.survey={})
 const state=Memory.dispatch||(Memory.dispatch={mask:0,fields:[],next:0})
 for(let j=1;j<P.rooms.length;j++){
   const room=Game.rooms[P.rooms[j]],ctrl=room&&room.controller
   if(!ctrl)continue
   const owner=ctrl.owner?.username||null,reservation=ctrl.reservation?.username||null
   const blocked=!!((owner&&owner!==me)||(reservation&&reservation!==me))
   const others=room.find(FIND_HOSTILE_CREEPS).filter(c=>c.getActiveBodyparts(WORK)||c.getActiveBodyparts(CLAIM))
   const pressure=P.coords[j].map(([x,y])=>others.filter(c=>c.pos.inRangeTo(x,y,3)).length)
   if(!known[j]||known[j].blocked!==blocked)state.next=0
   known[j]={seen:t,owner,reservation,blocked,pressure,
     expires:ctrl.reservation?t+ctrl.reservation.ticksToEnd:0}
 }
 const c=find()
 if(c&&!c.spawning){
   const m=c.memory
   if(c.room.name===P.rooms[0]&&m.back){delete m.route;delete m.back}
   if(!m.route){
     const rank=f=>(known[f>>1]?.seen||-5000)+bias(f)
     m.route=fields.slice().sort((a,b)=>rank(a)-rank(b))[0]
   }
   if(c.room.name===P.rooms[m.route>>1])m.back=true
   const j=m.back?0:m.route>>1
   transit.go(c,new RoomPosition(...P.controllers[j],P.rooms[j]),5,m.route)
 }
 const valid=f=>{
   const v=known[f>>1]
   return v&&!v.blocked&&t-v.seen<=1600
 }
 const capacity=sp.room.controller.level>=4?5:sp.room.controller.level>=3?4:crew.length>=22?3:crew.length>=14?2:1
 if(t>=state.next||state.fields.some(f=>!valid(f))||state.capacity!==capacity){
   const ready=home.every(f=>['m','c'].every(role=>crew.some(c=>
     !c.spawning&&c.memory.role===role&&c.memory.field===f.i)))
   const rank=f=>{
     const v=known[f>>1]
     return bias(f)+v.pressure[f%2]*(P.policy==='avoid'?65:5)
        -(v.reservation===me?24:0)-(state.fields.includes(f)?12:0)
   }
   const candidates=fields.filter(valid).sort((a,b)=>rank(a)-rank(b))
   const proposed=ready&&crew.length>=8?candidates.slice(0,capacity):state.fields.filter(valid)
   state.fields=proposed
   state.mask=proposed.reduce((m,f)=>m|(1<<f),0)
   state.next=t+(ready&&proposed.length?200:12)
   state.capacity=capacity
 }
 const field=state.fields[0]
 return {intel:field?{...known[field>>1],field}:null,mask:state.mask}
}
