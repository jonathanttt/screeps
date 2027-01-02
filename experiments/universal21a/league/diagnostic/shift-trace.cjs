'use strict'
// Engine-side observer. No writes to a game script or to any player memory.
const {slot,horizon}=require('./sentry-run.cjs')
const add=(o,k,n=1)=>o[k]=(o[k]||0)+n
const workOf=(c,C)=>c.body.filter(b=>b.type===C.WORK).length
function watch(){
 const receipts=require('./invoice.cjs').watch()
 const leg=require('./end-leg.cjs').watch()
 const cohort={},trucks={},births=[],frames=[],wait={},assignments=[]
 let old=new Map(),last
 return ctx=>{
   const {all,owner,seat,t,C,mem,logs}=ctx,a=mem[seat],now=t+slot
   const totals=leg(ctx),v=a.v13eStatus,j=a.v21i?.j||{},h=v?.homeBudget
   const sp=all.find(c=>c.type==='spawn'&&owner(c)===seat)
   const here=all.filter(c=>c.room===sp.room),ctrl=here.find(c=>c.type==='controller')
   const mines=here.filter(c=>c.type==='source')
   const next=new Map(),r=(c,p)=>Math.max(Math.abs(c.x-p.x),Math.abs(c.y-p.y))
   const near=c=>mines.some(s=>r(c,s)<=2)
   const state={t,energy:v?.energy,cap:v?.capacity,next:h?.next,price:h?.cost,
     shift:j.shift,target:h?.target,work:h?.work,mode:v?.decision?.mode,held:j.reserve||0,due:j.due,
     seated:0,walking:0,forming:0,early:0,cars:0,stored:0}
   let born,busy
   for(const c of all){
     if(c.type!=='creep'||owner(c)!==seat)continue
     const p=a.creeps?.[c.name]||{},role=p.role,load=c.store?.energy||0,work=workOf(c,C),prev=old.get(c._id)
     const u=['w','u'].includes(role),car=role==='c',at=c.room===sp.room
     if(c.spawning){
       busy=role||'?'
       if(t&&!prev){
         const cost=c.body.reduce((n,b)=>n+C.BODYPART_COST[b.type],0)
         births.push({t,role:busy,cost,name:c.name,work,slot:p.slot,shift:!!p.shift})
         born=busy
       }
     }
     const inRange=u&&!c.spawning&&at&&r(c,ctrl)<=3
     next.set(c._id,{name:c.name,role,load,inRange})
     if(u){
       const q=cohort[c.name]||={first:t,slot:p.slot,work,inside:0,dry:0,outside:0}
       q.last=t
       if(c.ageTime)q.due=c.ageTime-slot
       if(c.spawning){state.forming+=work;continue}
       q.ready??=t
       if(inRange){state.seated+=work;q.arrive??=t}
       else state.walking+=work
       if(c.ageTime-now<=150)state.early+=work
       if(t<horizon){
         if(inRange){q.inside+=work;if(!load)q.dry+=work}
         else q.outside+=work
       }
     }
     if(!car||!at||c.spawning)continue
     state.cars++
     const b=trucks[c.name]||={near:0,idle:0,gained:0,spent:0,turns:0,back:0,journeys:[]}
     if(t<horizon&&near(c)){b.near++;if(prev&&load===prev.load&&!p.out)b.idle++}
     if(!prev||prev.role!=='c')continue
     if(load>prev.load){
       b.gained+=load-prev.load
       b.start??=t
     }
     if(load<prev.load){
       b.spent+=prev.load-load
       if(!load&&b.start!=null){
         b.journeys.push(t-b.start)
         b.turns++
         delete b.start
       }
     }
   }
   if(t)for(const log of logs)for(const e of JSON.parse(log||'[]')){
     const from=old.get(e.objectId)
     if(e.event===C.EVENT_TRANSFER&&from?.role==='c'&&trucks[from.name]&&e.data.resourceType===C.RESOURCE_ENERGY)
       add(trucks[from.name],old.get(e.data.targetId)?.inRange?'toSeat':'other',e.data.amount)
   }
   for(const c of here)if(c.type==='energy'&&near(c))state.stored+=c.energy
   if(t){
     const cause=born?'spawn-'+born:busy?'busy-'+busy:j.floor?'floor':j.hold?'hold':
       !h?'fallback':h.next?'bid-'+h.next:'idle'
     if(state.seated<12)add(wait,cause)
     const key=[cause,h?.cost,h?.work,h?.target,j.due,j.reserve,state.seated,state.forming,state.walking].join(',')
     if(key!==last)assignments.push({...state,cause})
     last=key
   }
   if(t%50===0)frames.push(state)
   old=next
   return Object.assign(totals,{cohort,trucks,births,frames,wait,assignments,decision:a.shift,receipts:receipts(ctx)})
 }
}
module.exports={watch}
