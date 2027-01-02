'use strict'
// Use the actual packed planner in both phases, with controlled surrounding
// bids. This is a dispatch test, not a match or a prediction of win rate.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'../../experiments/universal21a')
const diagnostic=name=>require(path.join(root,'league/diagnostic',name+'.cjs'))
const baseline=fs.readFileSync(path.join(root,'v22/pressure/lab/baseline/u16scale.js'),'utf8')
function programs(i=4){
 const {job,r}=diagnostic('pursuit').build(i,'Charter')
 const medic=diagnostic('sentry').patch(r.modules[job.seat],'Medic')
 const mode=k=>diagnostic('spawn-slot').patch(medic,k)
 return {Last:mode('Last'),Shift:mode('Shift'),Pier:mode('Pier')}
}
function probe(code,mode='reserve',options={}){
 const dependencies={
   economy:{current:()=>null,carry:(sp,f,n)=>n,fund:()=>true},
   jControl:{local:()=>options.critical?{memory:{role:'m'}}:null},
   fleet16:{target:(sp,P,f,n)=>n},
   kPlus:{invest:()=>6},
   tech:{plan:()=>({target:20})},
   desk:{workforce:()=>20}
 }
 const room={name:'A',controller:{level:4},energyCapacityAvailable:700,energyAvailable:700}
 const state={module:{exports:{}},Game:{time:5001},WORK:'work',MOVE:'move',CARRY:'carry',CREEP_SPAWN_TIME:3,
   Memory:{v13eStatus:{decision:{mode}},v21i:{j:{work:10}},shift:{seats:8}},
   BODYPART_COST:{work:100,carry:50,move:50},
   require(id){
    const k=id.replace(/^he_/,'')
    assert(dependencies[k],'uncontrolled dependency '+k)
    return dependencies[k]
   }}
 if(options.shift){
   const ctx={...state,module:{exports:{}}}
   vm.runInNewContext(options.shift,ctx)
   dependencies.shift=ctx.module.exports
 }
 const creep=(role,field,slot,ticksToLive=1300)=>({
   room,memory:{role,field,slot,v13e:true},ticksToLive,
   body:Array.from({length:role==='c'?6:5},()=>({type:role==='c'?'carry':'work',hits:100}))
 })
 const fields=[0,1].map(i=>({i,j:0,weight:5,delivery:8,posts:[{},{}]}))
 const crew=fields.flatMap(({i})=>[creep('m',i,0),creep('c',i,0),creep('c',i,1)])
 for(const [i,ttl] of (options.ttls||[59,95,128,158]).entries())crew.push(creep('u',i%2,i,ttl))
 const P={steps:[5,5,0,0,7],costs:[5,5,0,0,7]},sp={room}
 if(options.shift)dependencies.shift.plan(sp,crew,state.Memory.v21i.j,{ok:true,tick:5000,paths:{sources:fields,costs:P.costs}})
 const run=src=>{
   vm.runInNewContext(src,state)
   const answer=state.module.exports.planSpawn({crew,fields,P,sp,seatCount:8})
   const q=state.Memory.v13eStatus.succession
   return {result:answer?.idle?'idle':answer?.memory?.role||'none',legacyCalled:!!q,lead:q?.lead??null,
    spacing:q?.spacing??null,dueIn:q?.dueIn??null,shift:!!answer?.memory?.shift}
 }
 return run(code)
}
// Counterfactual for this probe only. Reuse the already embedded planner.
// Only ask for a due replacement when the primary budget returned idle.
// No change to saved competitors, existing orders or the live branch.
function bridge(code){
 const gate='  if(early)return early'
 assert.equal(code.split(gate).length,2)
 return code.replace(gate,`  if(early){
    if(early.idle && level>=3 && cap>=650 && Memory.v13eSuccessionOff!==true){
      const alt=nextUpgrader(crew,fields,P,seatCount,cap,true)
      if(alt?.urgent)return alt
    }
    return early
  }`)
}
function audit(){
 const roster=programs(),cases=[]
 for(const mode of ['reserve','economy','expand','sprint']){
   cases.push({version:'C6',mode,...probe(baseline,mode)})
   for(const [version,m] of Object.entries(roster)){
     for(const [phase,key] of [['F','u16scale'],['E','he_u16scale']]){
       cases.push({version,phase,mode,...probe(m[key],mode,{shift:m.shift})})
       if(version==='Shift')cases.push({version:'ProbeOnly',phase,mode,...probe(bridge(m[key]),mode,{shift:m.shift})})
     }
   }
 }
 return cases
}
if(require.main===module)console.table(audit())
module.exports={probe,audit,baseline,programs,bridge}
