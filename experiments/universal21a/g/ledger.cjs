'use strict'

// Passive, from a fresh start. No access to the bots' policy or intentions.
// A road/container loses its owner at completion. Keep its project sponsor
// and exact progressTotal (including swamp multiplier) from the previous tick.
// Never claim its stored energy as private inventory.
function create(rooms,players,owner,C){
  const key=o=>o.room+':'+o.x+':'+o.y+':'+o.structureType
  const casualties=players.map(()=>({damage:0,deaths:0,attackDeaths:0,lostCost:0,lostCargo:0}))
  const stock=()=>({
    liquid:0,spawnEnergy:0,extensionEnergy:0,creepEnergy:0,storageEnergy:0,towerEnergy:0,otherEnergy:0,
    creepValue:0,spawningValue:0,builtValue:0,roadValue:0,extensionValue:0,towerValue:0,storageValue:0,otherBuilt:0
  })
  let balances=players.map(stock),units=new Map(),assets=new Map(),sites=new Map(),last=0
  function step(tick,all,logs,mem){
    if(tick!==last+1)throw Error('Ledger requires consecutive ticks from 1')
    last=tick
    balances=players.map(stock)
    const live=new Map(),built=new Map(),projects=new Map()
    for(const o of all){
      if(o.type==='creep'){
        const prev=units.get(o._id),i=prev?.i??owner(o)
        if(!balances[i])continue
        const s=balances[i],cargo=o.store?.energy||0
        const cost=prev?.cost??o.body.reduce((sum,b)=>sum+C.BODYPART_COST[b.type],0)
        const life=prev?.life??(o.body.some(b=>b.type===C.CLAIM)?C.CREEP_CLAIM_LIFE_TIME:C.CREEP_LIFE_TIME)
        const born=prev?.born??(o.spawning?null:tick)
        live.set(o._id,{i,cargo,cost,life,born})
        if(o.spawning){s.spawningValue+=cost;continue}
        s.creepEnergy+=cargo
        s.liquid+=cargo
        // No renewals in this experiment. TTL from first active sight is an
        // estimate. Body hits measure physical condition, not exact utility.
        const hp=Math.min(1,Math.max(0,o.hits/(100*o.body.length)))
        s.creepValue+=cost*hp*Math.max(0,life-(tick-born))/life
        continue
      }
      if(o.type==='constructionSite'){
        const i=owner(o)
        if(balances[i]&&o.progressTotal>0)projects.set(key(o),{i,cost:o.progressTotal})
        continue
      }
      if(!Object.hasOwn(C.CONSTRUCTION_COST,o.type))continue
      let a=assets.get(o._id)
      if(!a){
        const i=owner(o)
        const site=sites.get(key({...o,structureType:o.type}))
        const privateStore=!!balances[i]&&o.type!=='road'&&o.type!=='container'&&o.type!=='constructedWall'
        if(!privateStore&&!site)continue
        a={i:privateStore?i:site.i,privateStore,cost:tick===1?0:site?.cost??C.CONSTRUCTION_COST[o.type]}
      }
      built.set(o._id,a)
      const s=balances[a.i]
      if(a.privateStore){
        const n=o.store?.energy||0
        s.liquid+=n
        const field=o.type+'Energy'
        s[Object.hasOwn(s,field)?field:'otherEnergy']+=n
      }
      const field=o.type+'Value'
      s[Object.hasOwn(s,field)?field:'otherBuilt']+=a.cost
      s.builtValue+=a.cost
    }
    const hurt=new Set(),dead=new Set()
    for(const raw of logs){
      if(!raw||raw==='[]')continue
      for(const {event,objectId,data} of Array.isArray(raw)?raw:JSON.parse(raw)){
        if(event===C.EVENT_ATTACK){
          const u=units.get(data.targetId)
          if(u){casualties[u.i].damage+=data.damage;hurt.add(data.targetId)}
        }else if(event===C.EVENT_OBJECT_DESTROYED&&data.type==='creep')dead.add(objectId)
      }
    }
    for(const id of dead){
      const u=units.get(id)
      if(!u)continue
      const s=casualties[u.i]
      s.deaths++
      if(hurt.has(id)){
        s.attackDeaths++
        s.lostCost+=u.cost
        s.lostCargo+=u.cargo
      }
    }
    units=live;assets=built;sites=projects
  }
  function snapshot(){
    return balances.map((s,i)=>({...s,creepValue:Math.round(s.creepValue),...casualties[i]}))
  }
  return {step,snapshot}
}
module.exports={create}
