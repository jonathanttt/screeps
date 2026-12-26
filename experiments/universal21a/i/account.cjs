'use strict'
// Read-only. All bodies are unboosted. Count paid orders once on entry into
// spawning, including unfinished units at the horizon. No name/ID in summaries.
function create(rooms,players,candidate,owner,C){
  const home=rooms[players[candidate].room]
  const sides=players.map(()=>({
    raidCost:0,raidCount:0,escortCost:0,escortCount:0,truckCost:0,truckCount:0,
    truckReturned:0,truckDelivered:0
  }))
  const combat=players.map(()=>players.map(()=>({
    first:null,strikes:0,damage:0,counters:0,removed:0,lethal:0,deathEvents:0,
    lostCost:0,lostCargo:0,hpLoss:0
  })))
  let prev=new Map(),last=0
  function step(tick,all,logs,mem){
    if(tick!==last+1)throw Error('Missing account observation')
    last=tick
    const next=new Map(),hurt=new Map(),dead=new Set()
    for(const o of all){
      if(o.type!=='creep'&&o.type!=='tower')continue
      const old=prev.get(o._id),i=old?.i??owner(o)
      if(!sides[i])continue
      if(o.type==='tower'){next.set(o._id,{i,tower:true});continue}
      const m=mem[i]?.creeps?.[o.name]
      const role=old?.role??m?.v21i??(m?.role==='raider'?'raid':m?.role==='escort'?'escort':'other')
      const cost=old?.cost??o.body.reduce((n,p)=>n+C.BODYPART_COST[p.type],0)
      if(!old&&o.spawning&&(role==='raid'||role==='escort'||role==='truck')){
        sides[i][role+'Count']++
        sides[i][role+'Cost']+=cost
      }
      next.set(o._id,{i,cost,role,hp:o.hits,e:o.store?.energy||0,ext:o.room!==home,
        exported:0,tag:0,gain:0,give:0})
    }
    for(const raw of logs){
      if(!raw||raw==='[]')continue
      for(const {objectId,event,data} of Array.isArray(raw)?raw:JSON.parse(raw)){
        const a=prev.get(objectId)
        if(event===C.EVENT_ATTACK){
          const b=prev.get(data.targetId)
          if(!a||!b||b.tower||a.i===b.i)continue
          const cell=combat[a.i][b.i]
          cell.first??=tick
          cell.strikes++
          cell.damage+=data.damage
          if(data.attackType!=null&&data.attackType===C.EVENT_ATTACK_TYPE_HIT_BACK)cell.counters++
          let parts=hurt.get(data.targetId)
          if(!parts){parts=players.map(()=>0);hurt.set(data.targetId,parts)}
          parts[a.i]+=data.damage
        }else if(event===C.EVENT_OBJECT_DESTROYED&&data.type==='creep')dead.add(objectId)
        else if(event===C.EVENT_TRANSFER&&data.resourceType==='energy'){
          const b=prev.get(data.targetId)
          if(b?.role==='truck')b.gain+=data.amount
          if(a?.role==='truck')a.give+=data.amount
        }
      }
    }
    // Resolve focus fire once per target. Break damage ties in seat order.
    // A missing target may also have expired. A destruction event is kept
    // separate so that a missing event cannot erase an observed removal.
    for(const [id,parts] of hurt){
      const a=prev.get(id),b=next.get(id),total=parts.reduce((n,d)=>n+d,0)
      if(!total)continue
      const cell=combat[parts.indexOf(Math.max(...parts))][a.i]
      cell.hpLoss+=Math.min(total,Math.max(0,a.hp-(b?.hp??0)))
      if(!b){
        cell.removed++
        cell.lethal+=Number(total>=a.hp)
        cell.deathEvents+=Number(dead.has(id))
        cell.lostCost+=a.cost
        cell.lostCargo+=a.e
      }
    }
    // C is a pure carrier. Track its cargo crossing back home net of any
    // carried out. Count only first home transfers attributable to this load.
    for(const [id,b] of next){
      if(b.i!==candidate||b.role!=='truck')continue
      const a=prev.get(id)
      if(!a)continue
      const s=sides[b.i]
      if(a.ext&&!b.ext){
        b.tag=Math.max(0,b.e-a.exported)
        s.truckReturned+=b.tag
      }else if(b.ext)b.exported=a.ext?a.exported:b.e
      if(!a.ext&&a.tag){
        const credits=Math.max(0,a.give-(a.e-a.tag)-a.gain)
        s.truckDelivered+=Math.min(credits,a.tag)
        if(!b.ext)b.tag=Math.min(b.e,Math.max(0,a.tag-credits+Math.min(0,b.e-a.e-a.gain+a.give)))
      }
    }
    prev=next
  }
  const snapshot=()=>({sides:sides.map(s=>({...s})),combat:combat.map(row=>row.map(c=>({...c})))})
  return {step,snapshot}
}
module.exports={create}
