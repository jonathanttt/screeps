'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
function apply(source,mode){
  if(mode==='C6')return {...source}
  assert(['Open','Split'].includes(mode))
  const m={...source,frontier:fs.readFileSync(require.resolve('./frontier.js'),'utf8').replaceAll('\r\n','\n')}
  function replace(k,old,value){
    assert.equal(m[k].split(old).length,2,old)
    m[k]=m[k].replace(old,()=>value)
  }
  replace('territory','room.find(FIND_HOSTILE_CONSTRUCTION_SITES).length',
    "require('frontier').hard(room.find(FIND_HOSTILE_CONSTRUCTION_SITES),STRUCTURE_ROAD)")
  if(mode==='Open')return m
  const edit=(a,b)=>replace('u18remote',a,b)
  edit('  if (!keep(state.target)) state.target = names.filter(n => fresh(n) && rank(n) < 0)',`  const pilot=require('frontier')
  // Never let the primary command take over a staffed trial.
  if (!keep(state.target)) state.target = names.filter(n => n!==state.secondary && fresh(n) && rank(n) < 0)`)
  edit('  const info = rooms[target]',`  const info = rooms[target]
  const prior=state.secondary
  const second=state.secondary=pilot.choose(target,prior,names.map(name=>{
    const i=rooms[name]
    return {name,near:i.path?.length===2,seen:i.seen,blocked:!!i.blocked||!i.source,
      staffed:committed(name),cost:i.source?.cost,net:i.value,pause:i.restUntil||0}
  }),now)
  const aux=rooms[second]
  if(prior&&second!==prior&&rooms[prior]){
    rooms[prior].restUntil=now+500
    state.closed={room:prior,at:now,reason:rooms[prior].blocked||'stale'}
  }
  status.secondary=second
  status.closed=state.closed`)
  edit('if (m.target !== target || (m.returning', 'if ((m.target !== target && m.target !== second) || (m.returning')
  edit('if (m.target === target || c.spawning', 'if (m.target === target || m.target === second || c.spawning')
  edit('  const dock = target && Game.rooms[target]',`  const partners=units.filter(c=>second&&c.memory.target===second&&c.memory.role!=='scout')
  const ships=partners.filter(c=>!c.spawning)
  const port=second&&Game.rooms[second]&&loading(Game.rooms[second],aux.source,{})
  const dock = target && Game.rooms[target]`)
  edit('    } else if (!target || m.target !== target) {',`    } else if(second&&m.target===second){
      delete m.extra
      work(c,sp,ships,locals,aux,state,port,null)
    } else if (!target || m.target !== target) {`)
  edit("  if (!order && !scout && explore) order = ['scout', [MOVE]]",`  let trial=false
  if(!order&&second&&aux&&now>= (aux.restUntil||0)){
    const demand=pilot.offer({fresh:fresh(second),reserve:Memory.v13eStatus?.sustain?.reserve||0,
      stock:sp.room.storage?.store[E]||0,cap:sp.room.energyCapacityAvailable,
      threat:!!aux.blocked||!!Memory.v13eStatus.risk?.power,pending:partners.some(c=>c.spawning),
      miner:ships.some(c=>c.memory.role==='rm'&&c.getActiveBodyparts(WORK)>0),
      cars:ships.filter(c=>c.memory.role==='rc').length,back:aux.delivered||0,paid:aux.pilotPaid||0,
      age:now-(aux.lastUnload||-1000),cycle:territory.estimate(aux,sp.room.energyCapacityAvailable).cycle})
    if(demand){
      trial=true
      const p=demand.pairs
      order=demand.role==='rm'?['rm',[WORK,WORK,WORK,CARRY,MOVE]]:
        ['rc',[...Array(p).fill(CARRY),...Array(p).fill(MOVE)]]
    }
  }
  if (!order && !scout && explore) order = ['scout', [MOVE]]`)
  edit("target: role === 'scout' ? explore : target }","target: role === 'scout' ? explore : trial ? second : target, pilot:trial }")
  edit('    status.spawned = role',`    if(trial)aux.pilotPaid=(aux.pilotPaid||0)+body.reduce((n,p)=>n+BODYPART_COST[p],0)
    status.spawned = role`)
  for(const file of ['u18remote','territory','frontier'])new Function('module','require',m[file])
  return m
}
module.exports={apply}
