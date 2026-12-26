'use strict'
const assert=require('node:assert/strict')
const policy=require('./policy.cjs')

// Gate only the remote operation. Evidence is the last tick's event log at
// the colony's current outpost. Unknown actors, friendly workers, minerals,
// enemy home rooms visited by scouts, and unobserved rooms are not evidence.
function decide(previous,now,target,room){
  let harvest=0
  if(room&&room.name===target){
    const foes=new Set(room.find(FIND_HOSTILE_CREEPS).map(c=>c.id))
    if(foes.size){
      const sources=new Set(room.find(FIND_SOURCES).map(s=>s.id))
      for(const e of room.getEventLog()){
        if(e.event===EVENT_HARVEST&&foes.has(e.objectId)&&
            sources.has(e.data?.targetId)&&e.data.amount>0)harvest+=e.data.amount
      }
    }
  }
  const last=harvest?now:(previous?.last??null)
  const ticksLeft=last===null?0:Math.max(0,300-(now-last))
  const active=ticksLeft>0
  return {active,reason:harvest?'harvest':active?'hold':previous?.active?'expired':'clear',
    last,ticksLeft,room:harvest?target:(previous?.room??null),harvest}
}

function run(sp,P,crew){
  const v=Memory.v13e
  const out=v.outposts?.home===sp.room.name?v.outposts:null
  const target=out?.target
  const gate=decide(out?v.remoteStatus?.gate:null,Game.time,target,target&&Game.rooms[target])
  // Exactly one planner may issue intents each tick. Both use the same
  // outposts ledger, lines, role names, Creep memory and in-flight loads.
  // The D miner already falls back to ground harvest on a C body with
  // zero CARRY. Neither branch recycles or changes old bodies on switching.
  require(gate.active?'gateRemoteD':'gateRemoteC').run(sp,P,crew)
  v.remoteStatus.gate=gate
}

function install(modules){
  assert(!modules.gateRemoteC&&!modules.gateRemoteD,'G already installed')
  const source=modules.u18remote
  const enhanced=policy.install({...modules}).u18remote
  modules.gateRemoteC=source
  modules.gateRemoteD=enhanced
  modules.u18remote=["'use strict'",decide.toString(),run.toString(),'module.exports={run}'].join('\n')
  return modules
}

module.exports={install,decide}
