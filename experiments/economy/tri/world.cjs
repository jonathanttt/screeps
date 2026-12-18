'use strict'
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const read=s=>fs.readFileSync(path.join(__dirname,s),'utf8').replaceAll('\r\n','\n')
const grid=require('../../v9/grid.cjs')
const src=read('../../v9/grid.cjs')
// Share the V9 shortest-path implementation without modifying the V9 experiment.
const search=Function('rooms','assert',src.slice(src.indexOf('const coord='),src.indexOf('function board'))+
 src.slice(src.indexOf('function search('),src.indexOf('function makePlan('))+'\nreturn search')(grid.rooms,assert)
function prepare(seed,mode='avoid'){
 const world=grid.board(seed),homes=[0,8,2],targets=[1,3,4,5,6,7]
 const flip=([x,y])=>[49-x,y]
 world.terrain[2]=world.terrain[0].match(/.{50}/g).map(r=>[...r].reverse().join('')).join('')
 world.coords[2]=world.coords[0].map(flip)
 world.controllers[2]=flip(world.controllers[0]);world.spawns.push(flip(world.spawns[0]))
 const players=homes.map((home,i)=>{
   const spawn=world.spawns[i],order=[home,...targets],pick=a=>order.map(k=>a[k])
   const find=search(world,home,spawn,order)
   const paths=order.flatMap(j=>world.coords[j].map(point=>find(j,point)))
   paths.push(find(home,world.controllers[home],3))
   const routes=paths.map(a=>a.cells.map(([j,x,y])=>[order.indexOf(j),x,y]))
   const rooms=pick(world.rooms),costs=paths.map(a=>a.price),fieldGates=paths.map(a=>a.doors)
   assert(routes.every(r=>r.every(a=>a[0]>=0)))
   for(let f=2;f<14;f++)assert.equal(fieldGates[f].at(-1)[3],rooms[f>>1])
   return {spawn,seed,rooms,routeRooms:rooms,targets,policy:i===2?mode:'rush',order,
     coords:pick(world.coords),controllers:pick(world.controllers),terrain:pick(world.terrain),
     fieldGates,routes,costs,fleet:1,pioneer:true,upgraders:14}
 })
 const common={main:"module.exports.loop=require('adaptive').loop",scout:read('scout.js')}
 for(const k of ['adaptive','infra','transit'])common[k]=read('../../v9/ai/'+k+'.js')
 function change(k,a,b){
   assert.equal(common[k].split(a).length,2,'V9 drift '+a)
   common[k]=common[k].replace(a,()=>b)
 }
 change('transit','dest.roomName===P.rooms[1]','dest.roomName!==P.rooms[0]')
 change('transit','[gates(field),gates(2),gates(3)]','[gates(field)]')
 change('infra','const field=duration(2)<=duration(3)?2:3','const field=intel?.field||2')
 change('infra','reserve(c,P,field)\n  const structures','reserve(c,P,c.memory.route)\n  const structures')
 change('infra',"return order('v',[CLAIM,MOVE])","{ const o=order('v',[CLAIM,MOVE]); o.memory.route=field; return o }")
 change('infra','P.controllers[1][0]','P.controllers[i>>1][0]')
 change('infra','P.controllers[1][1]','P.controllers[i>>1][1]')
 common.infra=common.infra.replaceAll('P.controllers[1]','P.controllers[field>>1]').replaceAll('P.rooms[1]','P.rooms[field>>1]')
 const edit=(a,b)=>change('adaptive',a,b)
 edit('weight-P.costs[4]','weight-P.costs[14]')
 edit('[field(2),field(3)].sort(by(f=>f.weight)).slice(0,P.remoteSources==null?2:P.remoteSources)','Array.from({length:12},(_,k)=>field(k+2)).sort(by(f=>f.weight))')
 edit('m.room.name===names[1]','m.room.name===names[f.j]')
 edit('allocation=[0,0,0,0]','allocation=Array(14).fill(0)')
 edit('if (!c.store[E] && (m.out','if (c.room.name===names[0] && !c.store[E] && (m.out')
 edit('if(!free(post))','if(post && !free(post))')
 edit('if (!src || m.room.name','if(!post) continue\n      if (!src || m.room.name')
 edit(common.adaptive.slice(common.adaptive.indexOf('// A remote source'),common.adaptive.indexOf('function request')),'')
 edit('const intel=scout.observe(sp)\n  const mask=dispatch(crew,sp,intel)','const {intel,mask}=scout.observe(sp,crew,home)')
 // An idle truck is free to load at home. Release its old roster key to let
 // the original source request fresh capacity if it reopens.
 edit('m.field=home[m.slot%2].i',"m.field=home[m.slot%2].i\n      m.key='local-'+c.name")
 return {world,players,modules:players.map(p=>({...common,plan:'module.exports='+JSON.stringify(p)}))}
}
module.exports={prepare}
