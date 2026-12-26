'use strict'
const base=require('../f/match.cjs')
const assert=require('node:assert/strict')
const hash=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')

// The decision sees only our room and the previous tick's fleet plans.
// t counts completed ticks. A switch after T6000 affects the T6001 intents.
function decide(v,s,t,rcl,cap,lines,unsafe){
  s.t=t
  if(s.rcl3==null&&rcl>=3)s.rcl3=t
  const pairs=Math.min(7,Math.floor(cap/100))
  s.price=pairs*100
  s.gain=0
  s.load=null
  let short=false
  const next={}
  for(const l of lines){
    if(!(l.goal>0&&l.cycle>0&&l.work>0))continue
    const load=Math.floor(1000*l.capacity/l.goal)
    s.load=s.load===null?load:Math.min(load,s.load)
    // Proxy for unreserved production, no credit for transient piles.
    // Only count complete trips in 1200 ticks net of the spawn delay.
    const unmet=Math.max(0,Math.min(5,l.work*2)*l.cycle-l.capacity)
    const trips=Math.max(0,Math.floor((1200-6*pairs)/l.cycle))
    const gain=Math.floor(Math.min(50*pairs,unmet)*trips)
    s.gain=Math.max(s.gain,gain)
    if(!unsafe&&load<650&&gain>s.price&&pairs>=3){
      next[l.id]=(s.streak[l.id]||0)+1
      if(next[l.id]>=200)short=true
    }
  }
  s.streak=next
  s.low=Math.max(0,...Object.values(next))
  s.high=!unsafe&&(s.load===null||s.load>=900)?s.high+1:0
  const change=(phase,reason)=>{
    s.phase=phase;s.at=t;s.reason=reason;s.switches++
  }
  if(s.phase==='F'){
    if(v>=2&&v<=4&&t>=2000*(v+1))change('E','timer')
    if(v===5&&s.rcl3!=null)change('E','rcl3')
    if(v===6&&s.rcl3!=null&&t>=s.rcl3+3000)change('E','rcl3+3000')
    if((v===7||v===8)&&short)change('E','payback')
  }else if(v===8&&s.high>=350)change('F','recovered')
  return s
}

function dispatch(v,home,policy){
  return function(){
    const room=Game.rooms[home]
    const s=Memory.v21h||(Memory.v21h={phase:'F',reason:'opening',start:Game.time,
      at:0,switches:0,rcl3:null,streak:{},low:0,high:0})
    const before=Memory.v13eStatus
    const valid=before?.ok&&before.tick===Game.time-1
    const unsafe=!valid||before.wartime?.blockRemote||before.wartime?.pause||
      before.wartime?.restart||before.risk?.power>0||before.retreat?.active>0
    policy(v,s,Game.time-s.start,room.controller.level,room.energyCapacityAvailable,
      valid?before.remote?.fleetD||[]:[],unsafe)
    // One entry point per tick, one common Memory, all existing creeps stay.
    require(s.phase==='E'?'he_main':'hf_main').loop()
  }
}

// Isolate E's entire require graph. In particular, wartime and infra must
// not reach F's modified colony and economics while executing E.
function combine(f,e,v,home){
  const m={...f,hf_main:f.main}
  if(v===8)require('../f/risk.cjs').install(e)
  for(const [name,src] of Object.entries(e)){
    m['he_'+name]=src.replace(/require(\.resolve)?\((['"])(\.\/)?(\w+)\2\)/g,
      (_,resolve,q,dir,dep)=>{
        assert(Object.hasOwn(e,dep),'missing dependency '+dep)
        return 'require'+(resolve||'')+'('+q+(dir||'')+'he_'+dep+q+')'
      })
  }
  m.main="'use strict'\nmodule.exports.loop=("+dispatch.toString()+")("+v+','+JSON.stringify(home)+','+decide.toString()+')'
  return m
}
function match(seed,i,v){
  assert(/^H[0-8]$/.test(v),'unknown H variant')
  const r=base.match(seed,i,v==='H1'?'E':'F')
  if(v==='H0'||v==='H1')return r
  const k=r.candidate
  const e=base.match(seed,i,'E')
  const m=r.modules[k]=combine(r.modules[k],e.modules[k],Number(v[1]),r.world.rooms[r.players[k].room])
  r.players[k].hash=hash(m)
  r.remoteHash=hash(base.locked.flatMap(key=>[m[key],m['he_'+key]]))
  return r
}
module.exports={...base,match,decide}
