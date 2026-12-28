'use strict'
const assert=require('node:assert/strict'),{test}=require('node:test')
const {screen,plan,summarize,roster}=require('./captain.cjs')
function unit(x,role,weapon=0){
  return {hits:500,hitsMax:500,memory:{role},pos:{x,getRangeTo:t=>Math.abs(t.pos.x-x)},
    getActiveBodyparts:p=>p==='ranged_attack'?weapon:0}
}
test('one healthy escort can cover one pursuer outside firing range',()=>{
  const c=unit(10,'rc'),e=unit(14,'foe',2),a=unit(12,'intercept',2)
  const ok=(car=c,foes=[e],allies=[a])=>screen(car,foes,allies,'ranged_attack','attack')
  assert(ok())
  assert(!ok(c,[unit(13,'foe',2)]))
  assert(!ok(c,[e,e]))
  assert(!ok(c,[e],[unit(12,'intercept',1)]))
  assert(!ok(c,[e],[unit(10,'intercept',2)]))
  assert(!ok({...c,hits:350}))
  assert(!ok({...c,fatigue:1}))
  assert(!ok(c,[e],[{...a,spawning:true}]))
  assert(!ok(c,[e],[{...a,hits:200}]))
  assert(!ok(c,[{...e,getActiveBodyparts:()=>1}]))
})
test('only interceptors keep campaign orders, even when the unit planner demands retreat',()=>{
  const m=roster().Civil.m
  const module={},Memory={},Game={creeps:[unit(1,'intercept'),unit(2,'recon')],rooms:{}}
  for(const c of Game.creeps){
    c.my=true;c.room={name:'home'};c.name=c.memory.role;c.memory.block=true;c.cancelOrder=()=>{c.cancelled=true}
  }
  const plan=()=>({byName:{intercept:{order:'flee'},recon:{order:'hold'}}})
  new Function('module','require','Game','Memory',m.commands)(module,()=>({plan}),Game,Memory)
  module.exports.finish({room:{name:'home'}},{status:{}},{})
  assert(!Game.creeps[0].cancelled)
  assert(Game.creeps[1].cancelled)
  assert.equal(Memory.commandAudit.flee,1)
})
test('two independently rotated maps, paired common controls and no inactive winner',()=>{
  const jobs=plan()
  assert.deepEqual(jobs,require('./captain-lock.json'))
  const base=roster().Rally4.m
  for(const v of ['Civil','Captain']){
    const m=roster()[v].m
    const diff=Object.keys(m).filter(k=>m[k]!==base[k])
    assert.deepEqual(diff,v==='Captain'?['u18remote','he_u18remote','commands']:['commands'])
    for(const k of diff)new Function('module','require',m[k])
  }
  const rows=jobs.flatMap(j=>j.versions.map((version,i)=>({version,seat:j.roles[i],seed:j.seed,
    growth:100+i,tail:12+i,delivered:500,upgrades:300,survival:-200,commandAudit:{}})))
  assert.deepEqual(summarize(rows).repeat,[])
  for(const r of rows)r.commandAudit={flee:2}
  assert.deepEqual(summarize(rows).repeat,['Civil'])
  assert.throws(()=>summarize(rows.slice(1)))
})
