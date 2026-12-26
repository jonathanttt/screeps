'use strict'
const assert=require('node:assert/strict')
const base=require('../i/match.cjs')
const hash=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')
function match(seed,i,v){
  assert.equal(v,'J')
  const r=base.match(seed,i,'I4'),k=r.candidate,m=r.modules[k]
  m.jControl=require('node:fs').readFileSync(require.resolve('./policy.cjs'),'utf8').replaceAll('\r\n','\n')
  function patch(key,from,to){
    assert.equal(m[key].split(from).length,2,key+' hook '+from)
    m[key]=m[key].replace(from,()=>to)
  }
  function before(key,hook,add){patch(key,hook,add+'\n'+hook)}
  patch('iCampaign','={tick:now,victim:c.owner.username}','={tick:now,victim:c.owner.username,until:now+(c.ticksToLive||0)}')
  before('iCampaign',' const scout=live', " s.j=require('jControl').begin(sp,own,before,target,exposed,danger)")
  before('iCampaign',' if(sp.spawning)'," const rejected=require('jControl').military(s.j,tag)\n if(rejected){s.reason=rejected;return}")
  for(const p of ['', 'he_']){
    const u=p+'u18remote'
    before(p+'u16scale','  const early=homeBudget', "  const critical=require('jControl').local(crew,sp)\n  if(critical)return critical")
    before(u,'  let order\n  if(open && target', "  const j=Memory.v21i.j\n  if(j.floor)return")
    // Existing policy safety conditions, fresh intel and worker checks still
    // apply to earlier replacements. Re-evaluate the active line before paying.
    before(u,'    order=ordersD(sp.room.energyCapacityAvailable,fleet,healthy)',[
      "    const next=j.due==='rc'&&fleet.find(l=>l.source.id===j.line&&l.d.miners&&l.crew.some(c=>c.memory.role==='rc'&&c.ticksToLive<=j.eta))",
      "    if(next&&healthy('u')&&healthy('m')>=Math.min(2,P.coords[0].length)){",
      "      const n=j.reserve/100",
      "      order=['rc',[...Array(n).fill(CARRY),...Array(n).fill(MOVE)],j.line]",
      "      j.hold=true",
      "    }else"
    ].join('\n'))
    // If a real replacement bid is waiting to be funded, don't drain
    // the bank on discretionary builders, upgraders and extra local cars.
    before(p+'u18adaptive','    const scaled = scale.planSpawn',[
      "    if(Memory.v21i.j.hold && sp.room.energyAvailable<Memory.v21i.j.reserve)",
      "      return sp.room.energyCapacityAvailable-sp.room.energyAvailable"
    ].join('\n'))
  }
  patch('fBudget',"if(role==='rc'&&!critical&&line.trucks>=2)","if(role==='rc'&&!critical&&line.trucks>=2&&!Memory.v21i.j.hold)")
  patch('fBudget',"pending={commit,price,role,critical}","pending={commit,price,role,critical:critical||Memory.v21i.j.hold}")
  r.players[k].hash=hash(m)
  r.remoteHash=hash(base.locked.flatMap(key=>[m[key],m['he_'+key]]))
  return r
}
module.exports={...base,match}
