'use strict'
const assert=require('node:assert/strict')
// Pure sandbox decisions. Use the previous observation for demand. Neither
// benchmark duration nor precomputed routes are available to this controller.
function policy(){
  function capacity(o){
    const {level,have,limit,net,load,mode,floor,replace,energy,active,backlog,risk}=o
    const basic=Math.min(limit,level<2?0:level===2?5:8)
    const hold=reason=>({goal:have,reason})
    if(floor||['rebuild','emergency','recover'].includes(mode))return hold('survival')
    if(have<basic)return {goal:basic,reason:'core'}
    if(have>=limit)return hold('rcl')
    if(mode==='sprint'||energy<replace||net<7)return hold('liquidity')
    // Pay in small stages. At 1,000 the combat body is fully unlocked.
    // Beyond that only invest for proven freight demand or a busy factory.
    const defense=risk&&have<14
    const fleet=active>0&&backlog>350
    const production=load>=72&&active>0
    if(!defense&&!fleet&&!production)return hold('no-demand')
    const cap=defense?14:Math.min(20,6+Math.ceil(Math.max(350,backlog)/50))
    const goal=Math.min(limit,cap,have+2)
    if(goal<=have)return hold('enough')
    // Re-evaluate after each site. Even without decay, cap the next
    // 3,000-energy commitment at a quarter of 1,200 ticks of net receipts.
    if(net*1200<12000)return hold('payroll')
    return {goal,reason:defense?'escort':fleet?'freight':'busy'}
  }
  function plan(sp,decision,before){
    const v=Memory.v22,m=decision.metrics,room=sp.room,level=room.controller.level
    const have=room.find(FIND_MY_STRUCTURES).filter(s=>s.structureType===STRUCTURE_EXTENSION).length
    const backlog=Math.max(0,...(before.remote?.fleetD||[]).filter(l=>l.miners>0&&!l.contested)
      .map(l=>(l.goal||0)-(l.capacity||0)))
    const limit=CONTROLLER_STRUCTURES[STRUCTURE_EXTENSION][level]||0
    const j=Memory.v21i.j
    const q=capacity({level,have,limit,mode:v.mode,net:v.net,load:v.load,active:v.active,
      backlog,risk:v.axes.military>0,floor:j.floor||j.coverBid||j.due,
      replace:Math.max(m.replace||0,j.reserve||0),energy:room.energyAvailable})
    v.capital={...q,have,backlog}
  }
  function truck(base,available,goal,cargo,safe){
    if(!safe)return base
    return Math.max(base,Math.min(13,Math.floor(available/100),Math.ceil((goal-cargo)/50)))
  }
  function worker(base,available,gap,stock,work){
    if(!(work>=12&&stock>=10*work))return base
    return Math.max(base,Math.min(10,gap,Math.floor((available-200)/100)))
  }
  function guard(available,combat){
    if(!combat||available<700)return null
    return available>=1000?{r:2,h:2}:{r:2,h:1}
  }
  return {capacity,plan,truck,worker,guard}
}
function apply(base,scale){
  assert(base.v22Director&&!base.growth)
  const m={...base,growth:'module.exports=('+policy.toString().replaceAll('\r\n','\n')+')()'}
  function edit(key,from,to){
    assert.equal(m[key].split(from).length,2,key+' '+from)
    m[key]=m[key].replace(from,()=>to)
  }
  for(const p of ['','he_']){
    const main=p?'he_main':'hf_main',infra=p+'infra'
    const run="require('v22Director').run(spawn,plan,d,before)"
    edit(main,run,run+"\n    require('growth').plan(spawn,d,before)")
    edit(infra,'const capacity = level >= 6 || (level >= 5 && Memory.v22.vault) ? 8 : level >= 3 ? 7 : level === 2 ? 5 : 0',
      'const capacity = Memory.v22.capital.goal')
    const gate='Math.min(sp.room.energyCapacityAvailable,Math.max(650,Memory.v21i.j.reserve||0))'
    edit(infra,'sp.room.energyAvailable < sp.room.energyCapacityAvailable ||','sp.room.energyAvailable < '+gate+' ||')
    edit(infra,'(sp.room.energyAvailable >= sp.room.energyCapacityAvailable ||','(sp.room.energyAvailable >= '+gate+' ||')
    const target='const target = towerSite || ext || (stable && vaultSite)'
    edit(infra,target,target+"\n  if(target&&!state.hold)require('leanBank').bid("+gate+")")
    if(!scale)continue
    const remote=p+'u18remote'
    edit(remote,"   const payload=pairs*50\n   const cargo=d.capacity+payload*pending.filter(c=>c.memory.role==='rc').length",
      `   const cargo=d.capacity+pending.reduce((n,c)=>n+(c.memory.role==='rc'?c.store.getCapacity(E):0),0)
   const orderSize=require('growth').truck(pairs,sp.room.energyAvailable,d.goal,cargo,
     proven&&!risk&&!d.contested&&!j.due&&!j.floor&&miners>0)
   const carrier=orderSize===pairs?car:[...Array(orderSize).fill(CARRY),...Array(orderSize).fill(MOVE)]
   const payload=orderSize*50`)
    edit(remote,'truck:cost(car),payload','truck:cost(carrier),payload')
    edit(remote,'scale(d,cargo,pairs,j.work','scale(d,cargo,orderSize,j.work')
    edit(remote,"'scale',car,q.scale","'scale',carrier,q.scale")
    edit(p+'u16scale','const w=Math.min(cap>=650?5:cap>=550?4:3,Math.max(2,target-work))',
      `const base=Math.min(cap>=650?5:cap>=550?4:3,Math.max(2,target-work))
    const w=require('growth').worker(base,room.energyAvailable,target-work,economy.current()?.stock,work)`)
  }
  if(scale){
    const count='const count=Math.min(Math.floor(sp.room.energyCapacityAvailable/200),next?.danger||next?.retaliate?3:2)'
    edit('block',count,"const battle=require('growth').guard(sp.room.energyAvailable,next&&(next.danger||next.retaliate)&&!next.funded)\n const count=battle?battle.r:"+count.slice(12))
    edit('block','const armor=shield(', 'const armor=battle?0:shield(')
    edit('block','count*200+armor*60:50','count*200+armor*60+(battle?.h||0)*300:50')
    edit('block','...Array(count+armor).fill(MOVE),...Array(count).fill(RANGED_ATTACK)]',
      '...Array(count+armor+(battle?.h||0)).fill(MOVE),...Array(count).fill(RANGED_ATTACK),...Array(battle?.h||0).fill(HEAL)]')
    edit('block','if(c.spawning||!part(c,RANGED_ATTACK))continue',`if(c.spawning)continue
   if(part(c,HEAL)&&c.hits<c.hitsMax)c.heal(c)
   if(!part(c,RANGED_ATTACK))continue`)
  }
  return m
}
module.exports={policy,apply}
