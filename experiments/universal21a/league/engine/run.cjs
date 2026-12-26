'use strict'
// node run.cjs seed rotation leg challenger champion ticks port
const assert=require('node:assert/strict')
const {match,key}=require('./match.cjs')
function observe(league){
  const monitor=require('./combat.cjs').monitor(league.roles.length)
  const hiring=league.roles.map(()=>({sampled:0,evaluated:0,tightened:0,maximum:0}))
  const born=new Set(),parts=league.roles.map(()=>({}))
  return function(context){
    const {tick,result,mem,switchI,all,owner,C}=context
    const fights=(result.limit>=20000||league.roles.length===4) ? monitor(context) : null
    // Read the optional hiring budget after the sandbox tick. Count decisions,
    // not energy saved. An order still needs a free Spawn and enough energy.
    for(const [i,m] of mem.entries()){
      const s=m?.v13eStatus?.economy?.seatBudget
      if(!s)continue
      const h=hiring[i]
      h.sampled++
      if(!Number.isFinite(s.baseline)||!Number.isFinite(s.adjusted))continue
      h.evaluated++
      if(s.adjusted>=s.baseline)continue
      h.tightened++
      h.first??=tick
      h.maximum=Math.max(h.maximum,s.baseline-s.adjusted)
    }
    for(const o of all){
      if(o.type!=='creep'||!o.spawning||born.has(o._id))continue
      const seat=owner(o)
      if(seat<0)continue
      born.add(o._id)
      for(const {type} of o.body)parts[seat][type]=(parts[seat][type]||0)+C.BODYPART_COST[type]
    }
    if(tick===1)Object.assign(result,{league,roles:league.roles})
    if(tick===1||tick%50===0||tick===result.limit){
      // Symmetric post-tick instrumentation. It cannot enter the sandbox.
      switchI.league=mem.map((m,i)=>({
        parts:{...parts[i]},...(hiring[i].sampled?{hiring:{...hiring[i]}}:{}),...(fights?{fight:{...fights[i]}}:{}),
        phase:m.v21h?.phase,mode:m.v22?.mode||m.v13eStatus?.decision?.mode,
        reason:m.v22?.reason||m.v13eStatus?.decision?.reason,
        military:m.v21i?.counter?.mode,active:m.v13eStatus?.remote?.n?.active,
        target:m.v13eStatus?.remote?.target,axes:m.v22?.axes
      }))
    }
  }
}
function run(){
  if(!process.execArgv.includes('--no-node-snapshot')){
    const job=require('node:child_process').spawnSync(process.execPath,['--no-node-snapshot',__filename,...process.argv.slice(2)],{stdio:'inherit',windowsHide:true})
    if(job.error)throw job.error
    process.exit(job.status??1)
  }
  const [seed,rotation,leg,a,b,ticks,port]=process.argv.slice(2)
  assert(Number.isInteger(+ticks)&&+ticks>=100&&+ticks<=70000&&+ticks%50===0)
  const r=match(+seed,+rotation,+leg,a,b)
  const variant=key(a,b,+leg)
  if(process.env.LEAGUE_LOCK)assert.equal(JSON.stringify(r.league.normalized),process.env.LEAGUE_LOCK)
  process.argv.splice(2,process.argv.length-2,rotation,ticks,port,seed,variant)
  require('../../v22/engine.cjs').startMatch({dir:__dirname,match:()=>r,observe:observe(r.league)})
}
if(require.main===module)run()
module.exports={observe}
