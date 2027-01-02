'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {patch}=require('./dispatch.cjs')
const {r,job}=require('./pursuit.cjs').build(3,'Charter')
const base=require('./spawn-slot.cjs').patch(require('./sentry.cjs').patch(r.modules[job.seat],'Medic'),'Shift')
function inject(mode,key){
 const box={}
 new Function('module','Game',(mode==='Shift'?base:patch(base,mode))[key])(box,{time:120})
 return box.exports
}
test('a held reservation only earns marginal energy, not the existing sixth unit',()=>{
 const q={cycle:100,ctrl:20,work:3,cargo:600,pairs:7,quality:.9,window:500,upgrade:true,
  support:{},credit:4000,slots:2,held:true}
 const old=inject('Shift','pPackage').quote(q),change=inject('Credit','pPackage').quote(q)
 assert(old)
 assert(!change||change.gain<old.gain)
 assert.equal(patch(base,'Window').he_u18remote.includes('held:!!window&&!!info.reserved'),true)
 q.held=false
 assert.deepEqual(inject('Credit','pPackage').quote(q),inject('Shift','pPackage').quote(q))
})
test('protect only new vehicles assigned to a staffed, open, uncontested route',()=>{
 for(const mode of ['Shift','Dispatch','Joint','Credit'])for(const flag of ['open','closed','threat','expired']){
   const c={name:'x',memory:{target:'A',line:'a',role:'rc',dispatch:flag==='expired'?120:195},
     room:{name:'home'},ticksToLive:1400,store:{energy:0,getCapacity:()=>50}}
   const group=(room,line,goal,capacity,crew)=>({room,source:{id:line},d:{goal,capacity,miners:1,cycle:100},crew,info:{back:800,paid:400}})
   const fleet=[group('A','a',550,700,[c]),group('B','b',450,100,[])]
   const groups={A:{reach:flag!=='closed',info:{threat:flag==='threat'?5:0}},B:{reach:true,info:{}}}
   Object.assign(fleet[0].info,groups.A.info)
   inject(mode,'lanes').rotate('home',[c],groups,fleet,[],'energy')
   assert.equal(c.memory.line,['Dispatch','Joint'].includes(mode)&&flag==='open'?'a':'b')
 }
})
test('full and combined variants change only the planned modules',()=>{
 const keys=mode=>Object.entries(patch(base,mode)).filter(([k,v])=>base[k]!==v).map(([k])=>k).sort()
 assert.deepEqual(keys('Dispatch'),['he_u18remote','lanes','u18remote'])
 assert.deepEqual(keys('Credit'),['he_u18remote','pPackage','u18remote'])
 assert.deepEqual(keys('Joint'),['he_u18remote','lanes','pPackage','u18remote'])
})
