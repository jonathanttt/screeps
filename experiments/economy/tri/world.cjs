'use strict'
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const read=s=>fs.readFileSync(path.join(__dirname,s),'utf8').replaceAll('\r\n','\n')
const grid=require('../../v9/grid.cjs')
const src=read('../../v9/grid.cjs')
// Share the V9 shortest-path implementation without modifying the V9 experiment.
const search=Function('rooms','assert',src.slice(src.indexOf('const coord='),src.indexOf('function board'))+
 src.slice(src.indexOf('function search('),src.indexOf('function makePlan('))+'\nreturn search')(grid.rooms,assert)
const POLICIES=new Set(['rush','avoid','open','avoid-recycle','avoid-recycle-all'])
const CORNERS=[0,2,6,8]
const NAMES={0:'West',2:'North',6:'South',8:'East'}
function ensureCorner(world,corner){
 if(corner===0||corner===8)return
 const flipX=([x,y])=>[49-x,y],flipY=([x,y])=>[x,49-y]
 if(corner===2&&!world.spawns[2]){
   world.terrain[2]=world.terrain[0].match(/.{50}/g).map(r=>[...r].reverse().join('')).join('')
   world.coords[2]=world.coords[0].map(flipX)
   world.controllers[2]=flipX(world.controllers[0])
   world.spawns[2]=flipX(world.spawns[0])
 }
 if(corner===6&&!world.spawns[6]){
   world.terrain[6]=world.terrain[0].match(/.{50}/g).reverse().join('')
   world.coords[6]=world.coords[0].map(flipY)
   world.controllers[6]=flipY(world.controllers[0])
   world.spawns[6]=flipY(world.spawns[0])
 }
}
function spawnAt(world,corner){
 if(corner===0)return world.spawns[0]
 if(corner===8)return world.spawns[1]
 ensureCorner(world,corner)
 return world.spawns[corner]
}
function prepare(seed,mode='avoid',opts=null){
 if(!opts&&(mode==='avoid'||mode==='rush'))return prepareLegacy(seed,mode)
 const vacant=opts?.vacant??6
 assert(CORNERS.includes(vacant),'invalid vacant corner '+vacant)
 const homes=opts?.homes|| (vacant===6?[0,8,2]:CORNERS.filter(c=>c!==vacant))
 assert.equal(homes.length,3)
 assert(homes.every(h=>CORNERS.includes(h)&&h!==vacant)&&new Set(homes).size===3)
 const allRooms=[0,1,2,3,4,5,6,7,8]
 const targets=allRooms.filter(r=>!homes.includes(r))
 const world=grid.board(seed)
 for(const h of homes)ensureCorner(world,h)
 const seatMap=opts?.seats||Object.fromEntries(homes.map((h,i)=>[h,i===2?mode:'rush']))
 for(const [seat,policy] of Object.entries(seatMap)){
   assert(homes.includes(+seat),'policy assigned to vacant or invalid corner '+seat)
   assert(POLICIES.has(policy),'unsupported policy '+policy)
 }
 // The engine shares one adaptive module across all three players. The
 // exhaustive scan is a different module with the same in-game plan.
 const variants=new Set(Object.values(seatMap))
 const scanAll=variants.has('avoid-recycle-all')
 assert(!scanAll||!variants.has('avoid-recycle'),'cannot mix recycle algorithms in one match')
 const players=homes.map(home=>{
   const rawPolicy=seatMap[home]==='avoid-recycle-all'?'avoid-recycle':seatMap[home]||'rush'
   assert(POLICIES.has(rawPolicy),'unsupported policy '+rawPolicy)
   const recycle=Boolean(opts?.recycle||rawPolicy.endsWith('-recycle'))
   const policy=rawPolicy.replace(/-recycle$/,'')
   const hysteresis=rawPolicy==='avoid-recycle'?28:opts?.hysteresis||0
   const retarget=rawPolicy==='avoid-recycle'?300:opts?.retarget||0
   const spawn=spawnAt(world,home),order=[home,...targets],pick=a=>order.map(k=>a[k])
   const find=search(world,home,spawn,order)
   const paths=order.flatMap(j=>world.coords[j].map(point=>find(j,point)))
   paths.push(find(home,world.controllers[home],3))
   const routes=paths.map(a=>a.cells.map(([j,x,y])=>[order.indexOf(j),x,y]))
   const rooms=pick(world.rooms),costs=paths.map(a=>a.price),fieldGates=paths.map(a=>a.doors)
   assert(routes.every(r=>r.every(a=>a[0]>=0)))
   for(let f=2;f<14;f++)assert.equal(fieldGates[f].at(-1)[3],rooms[f>>1])
   return {name:NAMES[home],home,spawn,seed,rooms,routeRooms:rooms,targets,policy,rawPolicy,recycle,hysteresis,retarget,order,
     coords:pick(world.coords),controllers:pick(world.controllers),terrain:pick(world.terrain),
     fieldGates,routes,costs,fleet:1,pioneer:true,upgraders:14}
 })
 const common=buildCommon(true,scanAll)
 const modules=players.map(p=>({...common,plan:'module.exports='+JSON.stringify(p)}))
 // Report the runner alias while preserving the recorded plan hash.
 return {world,homes,vacant,players:players.map(p=>({...p,rawPolicy:seatMap[p.home]||'rush'})),modules}
}
function buildCommon(extended,scanAll=false){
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
 if(extended){
   // Rebind recalled local-* trucks and sheltered closed-field miners when a
   // remote source opens, and hold duplicate spawns while healthy retirees walk home.
   edit('const occupied=new Set(crew.map(c=>c.memory.key))',
`if(P.recycle){
    for(;;){
      const used=new Set(crew.map(c=>c.memory.key))
      const slot=roster.find(s=>!used.has(s.key)&&s.field>=2&&(mask&(1<<s.field)))
      if(!slot)break
      const minTtl=P.costs[slot.field]*2+90
      const donor=crew.find(c=>!c.spawning&&c.room.name===names[0]&&c.ticksToLive>=minTtl&&(
        slot.role==='c'?(c.memory.key.startsWith('local-')||(c.memory.role==='c'&&c.memory.field>=2&&!(mask&(1<<c.memory.field)))):
        c.memory.role==='m'&&c.memory.field>=2&&!(mask&(1<<c.memory.field))&&c.memory.slot===slot.slot))
      if(!donor)break
      Object.assign(donor.memory,{key:slot.key,role:slot.role,field:slot.field,slot:slot.slot,out:slot.role==='c'&&!!donor.store[E]})
      delete donor.memory.dock;delete donor.memory.shuttle;delete donor.memory._move
    }
  }
  const occupied=new Set(crew.map(c=>c.memory.key))
  if(P.recycle){
    const returning=crew.filter(c=>!c.spawning&&c.room.name!==names[0]&&c.memory.field>=2&&
      !(mask&(1<<c.memory.field))&&c.ticksToLive>=P.costs[c.memory.field]+210)
    for(const ret of returning){
      const hold=roster.find(s=>!occupied.has(s.key)&&s.field>=2&&(mask&(1<<s.field))&&s.role===ret.memory.role&&
        (s.role==='c'||s.slot===ret.memory.slot))
      if(hold)occupied.add(hold.key)
    }
  }`)
   if(scanAll){
     edit(`    for(;;){
      const used=new Set(crew.map(c=>c.memory.key))
      const slot=roster.find(s=>!used.has(s.key)&&s.field>=2&&(mask&(1<<s.field)))
      if(!slot)break`,
`    const used=new Set(crew.map(c=>c.memory.key))
    for(const slot of roster){
      if(slot.field<2||!(mask&(1<<slot.field))||used.has(slot.key))continue`)
     edit('if(!donor)break',
`// A missing miner can be on its way home. Still check every truck.
      if(!donor)continue
      used.delete(donor.memory.key)
      used.add(slot.key)`)
   }
   change('scout',
     'const pressure=P.coords[j].map(([x,y])=>others.filter(c=>c.pos.inRangeTo(x,y,3)).length)',
     'const raw=P.coords[j].map(([x,y])=>others.filter(c=>c.pos.inRangeTo(x,y,3)).length)\n   const prev=known[j]\n   const pressure=P.hysteresis&&prev&&t-prev.seen<=600?raw.map((v,k)=>Math.max(v,Math.round(prev.pressure[k]*65)/100)):raw')
   change('scout',
     "-(v.reservation===me?24:0)-(state.fields.includes(f)?12:0)",
     "-(v.reservation===me?24:0)-(state.fields.includes(f)?(P.hysteresis||12):0)")
   change('scout',
     'state.next=t+(ready&&proposed.length?200:12)',
     'state.next=t+(ready&&proposed.length?(P.retarget||200):12)')
 }
 return common
}
function prepareLegacy(seed,mode='avoid'){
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
 const common=buildCommon(false)
 return {world,players,modules:players.map(p=>({...common,plan:'module.exports='+JSON.stringify(p)}))}
}
module.exports={prepare,POLICIES,CORNERS,NAMES}
