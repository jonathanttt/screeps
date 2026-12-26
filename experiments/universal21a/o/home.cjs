'use strict'
const assert=require('node:assert/strict')

// Preserve a first truck, then use the same home checks and incremental
// payback calculation as the incumbent's ordersD. Include in-flight cars.
function scale(d,cargo,pairs,work,miners,trucks,upgraders,due,bid){
 if(!cargo||due)return true
 if(!upgraders||trucks<2||miners<3&&work<10)return false
 return cargo<d.goal&&bid({...d,capacity:cargo},pairs)
}

// Drop only against empty space already in transit. The miner resumes
// direct handoff if cargo is contested or the next truck is far away.
function buffer(team,ground,threat,resource){
 if(threat)return false
 return team.some(t=>t.memory.role==='rc'&&!t.memory.withdrawn&&!t.memory.returning&&
  t.ticksToLive>90&&t.store.getFreeCapacity(resource)>ground+20)
}

// A fourth escort must protect live workers on an actively contested line.
// Reuse the existing campaign's retasking, home reserve and rolling cost cap.
function shield(next,workers,cap){
 if(!next?.danger||!workers)return 0
 return Math.max(0,Math.min(2,Math.floor((cap-600)/60)))
}

function apply(base){
 const m={...base}
 const edit=(key,from,to)=>{
   assert.equal(m[key].split(from).length,2,key+' hook '+from)
   m[key]=m[key].replace(from,()=>to)
 }
 for(const k of ['u18remote','he_u18remote']){
  m[k]+='\n'+[scale,buffer].map(x=>x.toString()).join('\n')+'\n'
  // Three WORK covers a neutral source's five energy/tick. The extra
  // 200 energy and associated walking time only pay off under a reserve.
  edit(k,'cap>=650&&info.back>=1100&&!risk','cap>=650&&info.back>=1100&&!risk&&info.reserved>src.cost*3+100')
  edit(k,'if(miners&&q.scale>0&&d.trucks<6){',`if(miners&&q.scale>0&&d.trucks<6&&
     scale(d,cargo,pairs,j.work,healthy('m'),healthy('c'),healthy('u'),
       j.due==='rc'&&j.line===src.id,require('kPlus').remoteBid)){`)
  // Give the closest reachable truck first claim on ground drops. This
  // order is shared with Counter+ and calculated from actual terrain.
  edit(k,'if(room)l.dock=loading(room,src,{})',`if(room){
    l.dock=loading(room,src,{})
    const first=priority(room,src,l.dock,l.crew)
    if(first)units.unshift(units.splice(units.indexOf(first),1)[0])
   }`)
  edit(k,'space>=yieldNow||!c.store.getCapacity(E)||',
    'space>=yieldNow||!c.store.getCapacity(E)||buffer(team,dock?.stats.ground||0,info.threat,E)||')
 }
 // Candidate only. Keep the fourth unit conditional on a live defensive
 // claim, and include the extra MOVE for each TOUGH to retain full speed.
 m.block+='\n'+shield.toString()+'\n'
 edit('block','const next=force.length<(counter?4:3)?bids[0]:null',
   'const next=force.length<3||force.length===3&&bids[0]?.danger&&visible[bids[0].name]?.clients.length?bids[0]:null')
 edit('block','const cost=next?count*200:50',`const armor=shield(next,visible[dest]?.clients.length,sp.room.energyCapacityAvailable)
 const cost=next?count*200+armor*60:50`)
 edit('block','...Array(count).fill(MOVE)','...Array(armor).fill(TOUGH),...Array(count+armor).fill(MOVE)')
 return m
}
module.exports={apply,scale,buffer,shield}
