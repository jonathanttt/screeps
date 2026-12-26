'use strict'
const assert=require('node:assert/strict')
// One spawn, one decision. Proposals live only until this tick's commit.
function create(){
 let pending,s,home,bank
 const cost=body=>body.reduce((n,p)=>n+BODYPART_COST[p],0)
 function begin(sp,crew){
   pending=null
   home=crew
   bank=sp.room.energyAvailable
   s=Memory.v13eStatus.budget={home:null,remote:null,winner:null,reason:'idle',cost:0,benefit:null,charge:null}
 }
 // Reuse V19B's 25-tick samples, 600-tick horizon and visibility reset.
 // Bill the proposed car's actual cost and payload. Ignore the first cars:
 // loss of primary production is more expensive than a missed ROI estimate.
 function watch(line){
   const id=line.source.id,now=Game.time
   const book=Memory.v13e.payback||(Memory.v13e.payback={})
   const src=Game.getObjectById(id)
   if(!src||!Number.isFinite(src.energy)){delete book[id];return}
   let a=book[id]
   if(!a||a.last!==now-1)a=book[id]={energy:src.energy,harvest:0,delivery:0,points:[],start:now}
   a.harvest+=Math.max(0,a.energy-src.energy)
   a.energy=src.energy;a.last=now
   if((now-a.start)%25===0){
     a.points.push([a.harvest,a.delivery])
     if(a.points.length>24){
       const [h,d]=a.points.shift()
       a.gap=Math.max(0,a.harvest-h-(a.delivery-d))
     }
   }
 }
 function credit(id,n){
   const row=Memory.v13e.payback?.[id]
   if(row)row.delivery+=n
 }
 function offer(memory,body,line,commit){
   const role=s.remote=memory.role,price=cost(body)
   if(price>bank){s.reason='wait';return}
   const critical=role==='rm'||role==='scout'||(role==='rc'&&(!line||line.capacity<line.goal*.65))
   if(role==='rc'&&!critical&&line.trucks>=2){
     const payload=body.filter(p=>p===CARRY).length*CARRY_CAPACITY
     const gap=Memory.v13e.payback?.[memory.line]?.gap
     s.charge=price
     s.benefit=gap==null?null:Math.min(gap,payload*Math.floor(600/line.cycle))
     if(s.benefit==null||s.benefit<=price){s.reason='payback';s.blocked=true;return}
   }
   pending={commit,price,role,critical}
 }
 function take(){
   const q=pending
   pending=null
   if(q.commit()===OK){s.winner=q.role;s.reason='remote';s.cost=q.price;return true}
   return false
 }
 function local(body,role){
   s.home=role
   const workers=home.filter(c=>(c.memory.role===role||role==='u'&&c.memory.role==='w')&&(c.spawning||c.ticksToLive>45))
   const vital=role==='m'||(role==='c'&&workers.length<3)||(role==='u'&&workers.length<4)
   const mode=Memory.v13eStatus.decision?.mode
   const safe=['emergency','rebuild','recover','reserve'].includes(mode)
   if(pending){
     s.conflict=true
     if(!safe&&!vital&&(pending.critical||role==='b'&&pending.role==='rc')&&take())return false
   }
   s.reason=safe?'reserve':vital?'rebuild':'home'
   return true
 }
 function paid(body,role){s.cost=cost(body);s.winner=role;pending=null}
 function finish(){if(pending&&!s.winner)take();pending=null;home=null}
 return {begin,watch,credit,offer,local,paid,finish}
}
function install(modules){
 function patch(k,a,b){
   assert.equal(modules[k].split(a).length,2,k+' hook '+a.slice(0,60))
   modules[k]=modules[k].replace(a,()=>b)
 }
 modules.fBudget="'use strict'\nmodule.exports=("+create.toString()+")()"
 patch('main','    if (war.pause || war.blockRemote', "    require('fBudget').begin(spawn,home)\n    if (war.pause || war.blockRemote")
 patch('main','    status.tasks =',"    require('fBudget').finish()\n    status.tasks =")
 patch('colony','  const result = sp.spawnCreep', "  if(!require('fBudget').local(body,memory.role))return ERR_BUSY\n  const result = sp.spawnCreep")
 patch('colony','  if (result === OK) Memory.v13e.lastSpawn = Game.time',"  if(result===OK){Memory.v13e.lastSpawn=Game.time;require('fBudget').paid(body,memory.role)}")
 patch('u18remote','      state.delivered += delta',"      state.delivered += delta\n      if(m.line)require('fBudget').credit(m.line,delta)")
 patch('u18remote','  for(const line of fleet)status.fleetD.push(line.d=fleetPlan(line,info))',
   "  for(const line of fleet){status.fleetD.push(line.d=fleetPlan(line,info));require('fBudget').watch(line)}")
 patch('u18remote',"  if (sp.spawnCreep(body, 'v13e-' + role + '-' + now, { memory }) === OK) {",
   "  require('fBudget').offer(memory,body,fleet.find(l=>l.source.id===memory.line)?.d,()=>{\n    const rc=sp.spawnCreep(body,'v13e-'+role+'-'+now,{memory})\n    if(rc!==OK)return rc")
 patch('u18remote','    v.lastSpawn = now\n  }\n}', '    v.lastSpawn = now\n    return OK\n  })\n}')
 return modules
}
module.exports={create,install}
