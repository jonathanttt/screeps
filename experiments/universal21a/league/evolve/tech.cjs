'use strict'
const assert=require('node:assert/strict')

// Run in the colony's sandbox. No timers or world constants tied to a match.
function policy({techFeed,techReserve,techWork}){
  function protectedBid(status,j){
    const p=status?.decision,war=status?.wartime
    return !p?.metrics || !['economy','expand','reserve'].includes(p.mode) ||
      p.metrics.threats>0 || p.metrics.route>0 || war?.pause || war?.restart || war?.blockRemote ||
      status.defense?.deficit>0 || !j || j.floor || j.due || j.coverBid || j.hold || j.reserve>0
  }

  // Historical feed measures what reached existing seats. A controller pile
  // and actual net receipts can justify one additional body even when the
  // previous delivery rate was limited by too few WORK parts.
  function plan(status,j,base,work,room){
    const keep={target:base,extra:false}
    if(protectedBid(status,j)||room.controller.level<3||room.controller.level>=8)return keep
    const m=status.decision.metrics,e=status.economy
    if(!Number.isFinite(m.net)||!Number.isFinite(e?.stock)||!Number.isFinite(e.rate))return keep
    if(m.replace>room.energyAvailable||m.loss>=2||m.remoteNet<0)return keep
    const sustainable=Math.floor(m.net-techReserve)
    const runway=e.stock/Math.max(1,work,m.work||0)
    if(runway<techFeed||sustainable<=base||work<base-1)return keep
    // Never issue a new bid for less than a useful two-part improvement.
    const target=Math.min(techWork,sustainable,work+5)
    if(target-work<2)return keep
    return {target,extra:true}
  }
  function fund(status,room,work,parts,cost,travel,life){
    const m=status.decision.metrics
    // Even a solvent colony can lack liquid energy for the next replacement.
    if(m.replace>0 && room.energyAvailable-cost<m.replace)return false
    const net=Math.min(parts,m.net-techReserve-work)
    const gain=Math.floor(Math.max(0,life-travel)*net)
    status.economy.gain=gain
    return status.economy.fund=gain>=1.15*cost
  }

  // Only uncommitted return trips feed controller seats. A flex worker
  // temporarily mining must never pull a loaded truck back to the source.
  function worker(t,controller){
    return t.memory.role==='u' ||
      (t.memory.role==='w'&&t.pos.inRangeTo(controller,3)&&t.getActiveBodyparts(WORK)>0)
  }
  function urgency(t,booked,range){
    if(!t.memory||!['u','w'].includes(t.memory.role))return 0
    const w=t.getActiveBodyparts(WORK)
    if(!w)return 0
    const runway=((t.store[RESOURCE_ENERGY]||0)+booked)/w
    return Math.min(12,Math.max(0,techFeed+Math.min(4,range)-runway))
  }
  return {protectedBid,plan,fund,worker,urgency}
}

function apply(m,genes={}){
  const {techFeed=18,techWork=32,techReserve=3}=genes
  for(const [v,min,max] of [[techFeed,8,32],[techWork,22,40],[techReserve,1,6]])
    assert(Number.isInteger(v)&&v>=min&&v<=max,'invalid tech gene')
  assert(!m.tech&&m.lanes,'requires tactics E')
  const out={...m,tech:"'use strict'\nmodule.exports=("+policy.toString()+')('+JSON.stringify({techFeed,techWork,techReserve})+')\n'}
  function patch(k,src,code){
    assert.equal(out[k].split(src).length,2,k+' ambiguous hook '+src)
    out[k]=out[k].replace(src,()=>code)
  }
  for(const p of ['','he_']){
    const scale=p+'u16scale',remote=p+'u18remote'
    const baseline="require('desk').workforce(policy.metrics,economy.current()?.rate)"
    patch(scale,'const target='+baseline,
      "const tech=require('tech'), techBid=tech.plan(Memory.v13eStatus,Memory.v21i.j,"+baseline+",work,room)\n  const target=techBid.target")
    const fund="if(techBid.extra&&!tech.fund(Memory.v13eStatus,room,work,w,costOf(b),travel,CREEP_LIFE_TIME))return"
    if(p){
      const body="body(w,cap>=100*w+150?2:1,cap>=100*w+200?2:1)"
      patch(scale,"return job('u',slot%fields.length,slot,"+body+")",
        "const b="+body+"\n    const travel=Math.ceil(P.costs[4]*w/b.filter(p=>p===MOVE).length)\n    "+fund+
        "\n    return job('u',slot%fields.length,slot,b)")
    }else{
      patch(scale,"if(!economy.fund(work,b,costOf(b),travel,policy.mode==='expand'?20:15))return",
        fund+"\n    if(!techBid.extra&&!economy.fund(work,b,costOf(b),travel,policy.mode==='expand'?20:15))return")
    }
    patch(remote,"const pool=require('leanBank').allowUnload(sp)||!locals.some(w=>w.memory.role==='u')",
      "const pool=require('leanBank').allowUnload(sp)||!locals.some(w=>w.memory.role==='u')\n"+
      "  const tech=require('tech'),feed=!pool&&!tech.protectedBid(Memory.v13eStatus,Memory.v21i.j)")
    patch(remote,"...locals.filter(w=>w.memory.role==='u'),sp.room.storage",
      "...locals.filter(w=>feed?tech.worker(w,sp.room.controller):w.memory.role==='u'),sp.room.storage")
    patch(remote,"options.push({t,free,range,score})",
      "options.push({t,free,range,score:feed?score-tech.urgency(t,unload.book[t.id]||0,range):score})")
  }
  return out
}
module.exports={apply,policy}
