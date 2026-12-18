'use strict'
// Observe movement in the home room, including trucks on the way back
// to a mine. A stopped vehicle cannot turn its parking spot into a route.
const interval=1500
function transition(s,phase,site,reason){
 s.phase=phase;s.site=site;s.since=Game.time
 s.history.push({tick:Game.time,phase,site,reason})
 s.good=0;s.weak=0;s.blocked=0;s.prevIn=s.dropped;s.prevOut=s.picked
}
function init(){
 const s={history:[],heat:{},last:{},drops:0,pickups:0,dropped:0,picked:0,checks:[]}
 transition(s,'watch',null,'開始觀測')
 return s
}
function observe(s,fleet){
 const next={},empty=fleet.filter(t=>!t.memory.out&&!t.store[RESOURCE_ENERGY]&&!t.fatigue)
 for(const t of fleet){
   const k=t.pos.x+50*t.pos.y
   next[t.name]=k
   if(s.last[t.name]===k||s.last[t.name]==null)continue
   const row=s.heat[k]||(s.heat[k]=[0,0,0,0])
   if(t.store[RESOURCE_ENERGY]>=50&&t.memory.out){
     row[0]++
     if(empty.some(b=>t.pos.inRangeTo(b,5)))row[2]++
     row[3]|=1<<t.memory.field
   }else if(!t.store[RESOURCE_ENERGY])row[1]++
 }
 s.last=next
}
function choose(s,P,room){
 const dist=(x,y,[a,b])=>Math.max(Math.abs(x-a),Math.abs(y-b))
 const forbidden=new Set([...room.find(FIND_STRUCTURES),...room.find(FIND_MY_CONSTRUCTION_SITES)]
   .filter(o=>o.structureType!==STRUCTURE_ROAD).map(o=>o.pos.x+50*o.pos.y))
 let best=null
 for(const k in s.heat){
   const x=k%50,y=Math.floor(k/50)
   if(!s.heat[k][0]||forbidden.has(+k)||Math.min(x,y,49-x,49-y)<2||
     dist(x,y,P.spawn)<4||dist(x,y,P.controllers[0])<=4||P.coords[0].some(q=>dist(x,y,q)<2))continue
   let loaded=0,empty=0,meet=0,mask=0,walls=0
   for(let u=x-1;u<=x+1;u++)for(let v=y-1;v<=y+1;v++){
     const i=u+v*50,row=s.heat[i]
     if(P.terrain[0][i]==='1')walls++
     if(!row)continue
     loaded+=row[0];empty+=row[1];meet+=row[2];mask|=row[3]
   }
   if(loaded<15||empty<9||meet<6)continue
   const score=meet*3+Math.min(loaded,empty)+s.heat[k][0]-walls*2
   if(!best||score>best.score)best={x,y,field:(mask&4)?2:3,mask,score,loaded,empty,meet}
 }
 return best
}
function pressure(delivered,placed,blocked){
 // Don't pay for a store merely because cargo passes the site.
 return delivered>=3000&&(blocked>=8||placed-delivered>=350)
}
function review(s,P,room){
 const next=choose(s,P,room)
 s.heat={}
 if(s.phase==='watch'){
   if(next){
     s.lines=[2,3].filter(i=>next.mask&(1<<i))
     transition(s,'ground',next,'載貨與空車路線重疊')
   }
   return
 }
 const delivered=s.picked-s.prevOut,placed=s.dropped-s.prevIn
 const demand=pressure(delivered,placed,s.blocked)
 s.good=demand?s.good+1:0
 s.weak=delivered<1000?s.weak+1:0
 s.checks.push({tick:Game.time,delivered,placed,blocked:s.blocked,demand})
 s.prevOut=s.picked;s.prevIn=s.dropped;s.blocked=0
 if(s.good>=2&&Game.time<=20000&&room.controller.level>=3){
   transition(s,'build',s.site,'連兩期高需求且有積壓或取貨差額')
 }else if(s.weak>=2){
   if(next&&Math.max(Math.abs(next.x-s.site.x),Math.abs(next.y-s.site.y))>=3){
     s.lines=[2,3].filter(i=>next.mask&(1<<i))
     transition(s,'ground',next,'低使用量，移至其他車流交會處')
   }else transition(s,'watch',null,'低使用量，恢復直送觀測')
 }
}
function route(trucks,P,room,go,hub,hubs){
 const s=Memory.station||(Memory.station=init())
 if(s.phase==='watch'||s.phase==='ground'){
   const fleet=trucks.filter(t=>t.room.name===room.name&&t.memory.field>=2&&t.ticksToLive>60)
   observe(s,fleet)
   if(s.phase==='ground'&&s.bin&&room.find(FIND_DROPPED_RESOURCES).some(p=>p.pos.x===s.bin.x&&p.pos.y===s.bin.y&&p.resourceType===RESOURCE_ENERGY)&&fleet.some(t=>t.memory.out&&!t.memory.relayed&&t.store[RESOURCE_ENERGY]>=50&&
     Math.max(Math.abs(s.site.x-t.pos.x),Math.abs(s.site.y-t.pos.y))<=1))s.blocked++
   // Wait for any outstanding ground pile before switching policy.
   if(Game.time>=(s.next||3000)&&!s.bin){
     review(s,P,room)
     s.next=Game.time+interval
   }
 }
 if(s.phase==='build'&&room.find(FIND_STRUCTURES).some(o=>o.structureType===STRUCTURE_CONTAINER))
   transition(s,'container',s.site,'容器開始服務')
 if(s.phase==='watch'||s.phase==='build')return hub.relay(trucks,hubs,room.name)
 const config={lines:s.lines,sites:[s.site],container:s.phase==='container'}
 const rest=require('station').stage(trucks,config,room,go)
 return hub.relay(rest,hubs.map((h,i)=>s.lines.includes(i)?null:h),room.name)
}
module.exports={init,observe,choose,pressure,review,route}
