'use strict'
const {startMatch}=require('../i/run.cjs')
const {match}=require(process.argv[6].includes('_')?'./scenarios.cjs':'./match.cjs')
const births=new Set()
function observe({tick,result,switchI,candidate,mem,all,owner}){
 const p=result.policy??={floorTicks:0,reserveTicks:0,reasons:{},spawns:[],maxReserve:0}
 const j=switchI.j||{}
 const k=switchI.k||{}
 const stats=p.k??={reroute:{},paused:0,positiveReopen:0,renewQuotes:0,renewRejected:0,orders:[]}
 const route=k.reroute||'none'
 stats.reroute[route]=(stats.reroute[route]||0)+1
 if(k.paused)stats.paused++
 if(k.reopenGain>0)stats.positiveReopen++
 if(k.renewGain!=null){
   stats.renewQuotes++
   if(k.renewGain<=0)stats.renewRejected++
 }
 if(switchI.orders.at(-1)?.tick===tick)stats.orders.push({tick,...k})
 const why=j.reason||'unset'
 p.reasons[why]=(p.reasons[why]||0)+1
 if(j.floor)p.floorTicks++
 if(j.reserve>0)p.reserveTicks++
 p.maxReserve=Math.max(p.maxReserve,j.reserve||0)
 for(const c of all){
   if(c.type!=='creep'||!c.spawning||births.has(c._id)||owner(c)!==candidate)continue
   births.add(c._id)
   const role=mem[candidate]?.creeps?.[c.name]?.role
   p.spawns.push([tick,role||'?',why,j.due||null,j.reserve||0,j.eta??null,c.body.length*3])
 }
}
startMatch({dir:__dirname,match,observe})
