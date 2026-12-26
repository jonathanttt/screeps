'use strict'
const assert=require('node:assert/strict')
const K=require('./match.cjs')
const hash=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')

// Delivery may lag production. Let harvest overflow onto the pickup tile,
// then count persistent local stock as demand for haulage. No room names,
// opponent identities, map seeds or experiment end date enter this budget.
function invest(f,room){
  const stock=room.find(FIND_DROPPED_RESOURCES).reduce((n,o)=>
    n+(o.resourceType===RESOURCE_ENERGY&&o.pos.isNearTo(f.bay)?o.amount:0),0)
  const target=Math.ceil((f.delivery*2+10)/5)
  return Math.max(6,Math.min(30,target+(stock>=250?4:stock>=100?2:0)))
}
function remoteBid(d,pairs){
  // One sufficiently loaded truck beats several half-empty ones.
  const unmet=Math.max(0,Math.min(5,d.work*2)*d.cycle-d.capacity)
  const trips=Math.max(0,Math.floor((1250-pairs*6)/d.cycle))
  const value=Math.min(unmet,pairs*50)*trips+Math.min(250,d.ground||0)
  return d.ground>=300||value>pairs*100
}
function match(seed,i,v){
  assert.equal(v,'Kplus')
  const r=K.match(seed,i,'K'),k=r.candidate,m=r.modules[k]
  function patch(key,from,to){
    assert.equal(m[key].split(from).length,2,key+' hook '+from)
    m[key]=m[key].replace(from,()=>to)
  }
  m.kPlus="'use strict'\nexports.invest="+invest.toString()+"\nexports.remoteBid="+remoteBid.toString()
  for(const p of ['', 'he_']){
    const a=p+'u18adaptive',s=p+'u16scale',infra=p+'infra'
    // Engine overflow becomes a ground pile within range of the common bay.
    patch(a,'          (space >= m.getActiveBodyparts(WORK) * HARVEST_POWER) &&',
      '          (space >= m.getActiveBodyparts(WORK) * HARVEST_POWER || m.pos.isNearTo(f.bay)) &&')
    patch(a,".find((p) => p.resourceType === E && active.pos.isNearTo(p))",
      ".filter((p) => p.resourceType === E && active.pos.isNearTo(p)).sort((a,b)=>b.amount-a.amount)[0]")
    patch(a,"const scaled = controller.level >= 3 && sp.room.energyCapacityAvailable >= (P.steps[4] > 25 ? 650 : 700)",
      "const scaled = controller.level >= 3 && sp.room.energyCapacityAvailable >= 650")
    // Preserve K's emergency and rebuild fallbacks. During remote holds
    // keep home economics active instead of rebuilding the early roster.
    patch(s,"if(cap<400||room.controller.level>3||!['economy','expand'].includes(policy?.mode))return",
      "if(cap<400||!['economy','expand','reserve'].includes(policy?.mode))return")
    patch(s,"const goal=Math.max(6,Math.min(30,Math.ceil((f.delivery*2+10)/5)))",
      "const goal=require('kPlus').invest(f,room)")
    patch(s,p?'l.work<6&&l.team.length':'l.work<(cap>=650?5:6)&&l.team.length',
      'l.work<5&&l.team.length')
    patch(s,p?'const w=alone&&cap>=650?5:cap>=550?4:3':'const w=cap>=650?5:cap>=550?4:3',
      'const w=cap>=650?5:alone&&cap>=550?4:3')
    if(p)patch(s,"const workers=live('u',36+Math.ceil(P.costs[4]*2))",
      "const workers=['u','w'].flatMap(role=>live(role,36+Math.ceil(P.costs[4]*2)))")
    patch(s,"const target=Math.min(25,policy.workCap||fields.length*10)",
      "const target=Math.max(14,Math.min(22,Math.ceil((policy.metrics?.home||18)+(policy.metrics?.inbound||0)-4)))")
    patch(s,"const pairs=Math.min(5,Math.floor(cap/100),Math.max(3,l.goal-l.carry))",
      "const pairs=Math.min(6,Math.floor(cap/100),Math.max(3,l.goal-l.carry))")
    // Defer capital-heavy projects until stronger cash flow, while reacting
    // immediately to visible incursions. Continue repairing existing roads.
    patch(infra,'const capacity = level >= 3 ? 8 : level === 2 ? 5 : 0',
      'const capacity = level >= 6 ? 8 : level >= 3 ? 7 : level === 2 ? 5 : 0')
    patch(infra,'const wantTower = towerCount < towerGoal && invest',
      'if (defense?.status?.threats) state.breached = true\n  const wantTower = (level >= 5 || state.breached) && towerCount < towerGoal && invest')
    patch(infra,'const buildVault = stable && level >= 4','const buildVault = stable && level >= 6')
    patch(p+'u18remote','if(load<1&&d.trucks<7)',
      "if(load<1&&d.trucks<7&&require('kPlus').remoteBid(d,pairs))")
    patch(p+'u18remote','if(s.second&&d.miners<2&&d.work<5)',
      'if(s.second&&d.miners<2&&(d.work<3||(d.goal>5*d.cycle+200&&d.work<5)))')
  }
  r.players[k].hash=hash(m)
  r.remoteHash=hash(K.locked.flatMap(key=>[m[key],m['he_'+key]]))
  return r
}
module.exports={...K,match,invest,remoteBid}
