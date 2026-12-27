'use strict'
const assert=require('node:assert/strict')
function create(r,lean=false,spawns=null){
  const home=r.world.rooms[r.players[r.candidate].room],seat=r.candidate
  let prev=new Map(),lastSpawn=null,stamp=-1
  const pending=new Map(),prevBack={},lastHit={},cars=new Map(),seen=new Set()
  const dx={ticks:0,bids:[],blocks:[],first:{},segments:{},episodes:[],credits:[],cars:[],hiring:[]}
  const count=(o,k,n=1)=>o[k]=(o[k]||0)+n
  return function(ctx){
    const {tick,mem,result,logs,C,all,owner}=ctx
    assert.equal(++dx.ticks,tick)
    const me=mem[seat],obs=me.dx&&me.dx.tick!==stamp?me.dx:null
    if(obs){stamp=obs.tick;dx.clockOffset??=stamp-tick;assert.equal(stamp-tick,dx.clockOffset)}
    const period=tick<=5000?'early':tick<=8000?'middle':tick<=10000?'late':'tail'
    const bucket=dx.segments[period] ||= {ticks:0,builder:{},outlay:{},prior:{},rescueShots:0,blocked:0,withdraw:0}
    bucket.ticks++
    bucket.rescueShots+=obs?.rescue||0
    if(!lean&&obs?.builder){
      const b=obs.builder
      count(bucket.builder,b.original)
      if(b.original==='notFull'){
        const prev=lastSpawn&&tick-lastSpawn.tick<50?lastSpawn.kind:'none'
        count(bucket.prior,prev)
        if(b.spawn>=50)count(bucket,'spawnHasLoad')
      }
      if(b.go)count(bucket,'waived')
      if(me.v13e?.infra?.paid===stamp)bucket.withdraw++
    }
    if(!lean&&obs?.bid?.reject){bucket.blocked++;dx.blocks.push([tick,obs.bid.dest,obs.bid.braking?'brake':'cost'])}
    for(const order of lean?[]:obs?.spawn||[]){
      assert.equal(order.reject,false)
      dx.bids.push({tick,...order})
    }
    const next=new Map()
    let ext=0,spawning=false,order=null
    for(const c of all){
      if(owner(c)!==seat)continue
      if(c.type==='extension'&&c.room===home)ext++
      if(c.type!=='creep')continue
      const m=me.creeps?.[c.name]||{}
      next.set(c._id,{role:m.role,room:c.room,target:m.target})
      if(c.spawning)spawning=true
      if(c.spawning&&!seen.has(c._id??c.name)){
        seen.add(c._id??c.name)
        const cost=c.body.reduce((s,p)=>s+C.BODYPART_COST[p.type],0)
        const kind=m.v21i||m.role||'?'
        if(c.body.some(p=>p.type===C.HEAL))dx.first.heal??=tick
        lastSpawn={tick,kind}
        if(spawns)order={cost,kind}
        count(bucket.outlay,kind,cost)
        if(!lean)dx.hiring.push([tick,kind,c.name,cost])
      }
      if(!lean&&m.role==='rc'&&!c.spawning){
        const state=[m.target,c.room,!!m.withdrawn,!!m.arrived].join('/')
        if(cars.get(c.name)!==state){
          cars.set(c.name,state)
          dx.cars.push([tick,c.name,...state.split('/'),c.store?.energy||0])
        }
      }
    }
    if(spawns){
      spawns.step(tick,me,spawning,order)
      if(tick===result.limit)dx.spawn=spawns.finish(tick)
    }
    if(ext>=4)dx.first.ext4??=tick
    // A new incident begins on a hit to a remote worker after 100 quiet ticks.
    // If a prior incident is still unresolved, do not count a single delivery twice.
    for(const raw of logs)if(raw&&raw!=='[]'){
      for(const {event,data} of Array.isArray(raw)?raw:JSON.parse(raw)){
        if(event!==C.EVENT_ATTACK)continue
        const victim=prev.get(data.targetId)
        if(!victim||!['rm','rc'].includes(victim.role)||victim.room===home||!victim.target)continue
        const key=victim.target
        if(!pending.has(key)&&tick-(lastHit[key]??-200)>100){
          const episode={tick,target:key,room:victim.room,credit:null,delay:null}
          dx.episodes.push(episode);pending.set(key,episode)
        }
        lastHit[key]=tick
      }
    }
    for(const [key,line] of Object.entries(me.v13e?.outposts?.rooms||{})){
      const n=line.back||0,delta=n-(prevBack[key]||0)
      if(delta>0){
        if(!lean)dx.credits.push([tick,key,delta])
        const ep=pending.get(key)
        if(ep&&tick>ep.tick){ep.credit=tick;ep.delay=tick-ep.tick;pending.delete(key)}
      }
      prevBack[key]=n
    }
    prev=next
    if(tick===result.limit)result.diagnostic=dx
  }
}
module.exports={create}
