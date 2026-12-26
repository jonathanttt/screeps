'use strict'
const {startMatch}=require('../i/run.cjs')
const {match}=require('./match.cjs')
const births=new Set()
function observe({tick,result,switchI,candidate,mem,all,owner}){
 const p=result.policy??={floorTicks:0,reserveTicks:0,reasons:{},spawns:[],maxReserve:0}
 const j=switchI.j||{}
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
