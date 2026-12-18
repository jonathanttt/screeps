'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const grid=require('../v9/grid.cjs')
function change(text,a,b){
  assert.equal(text.split(a).length,2,'V9 drift: '+a)
  return text.replace(a,()=>b)
}
function configure(race,policy){
  assert(['avoid','split','dynamic'].includes(policy))
  race.players.forEach((p,i)=>{
    const alt=grid.makePlan(race.world,i,'open')
    assert.notEqual(alt.target,4,'Need a distinct open edge')
    const m=race.modules[i]
    p.policy=policy
    p.targets=[4,alt.target]
    p.routeRooms=[...new Set([...p.routeRooms,...alt.routeRooms])]
    if(policy==='split'){
      // Keep the closest source in the centre and the closest source at
      // the adjacent site. Each field retains its own gate chain and dock.
      const a=p.costs[2]<=p.costs[3]?2:3,b=alt.costs[2]<=alt.costs[3]?2:3
      p.rooms.push(alt.rooms[1])
      p.terrain[2]=alt.terrain[1]
      p.coords[1]=[p.coords[1][a%2],p.coords[1][1-a%2]]
      p.coords[2]=[alt.coords[1][0],alt.coords[1][b%2]]
      for(const k of ['costs','steps','fieldGates','routes']){
        p[k][2]=p[k][a]
        p[k][3]=alt[k][b]
      }
      m.transit=change(m.transit,'dest.roomName===P.rooms[1]','dest.roomName!==P.rooms[0]')
      m.scout=change(m.scout,'const field=P.costs[2]<=P.costs[3]?2:3','const field=2')
      m.infra=change(m.infra,'const field=duration(2)<=duration(3)?2:3','const field=2')
      m.adaptive=change(m.adaptive,'const j = i>>1','const j = i===3?2:i>>1')
      m.adaptive=change(m.adaptive,'m.room.name===names[1]','m.room.name===names[f.j]')
      m.adaptive=change(m.adaptive,'return state.mask',[
        'const altCtrl=Game.rooms[names[2]]?.controller',
        'const holder=altCtrl&&(altCtrl.owner||altCtrl.reservation)',
        'if(holder&&holder.username!==sp.owner.username)state.side=false',
        'else if(ready&&crew.length>=8&&sp.room.energyAvailable>=150)state.side=true',
        'return (state.mask&4)|(state.side?8:0)'
      ].join('\n  '))
    }else{
      p.alt=alt
      m.main=fs.readFileSync(path.join(__dirname,'decision.js'),'utf8').replaceAll('\r\n','\n')
      m.edgeplan="module.exports=require('plan').alt"
      for(const k of ['adaptive','scout','infra','transit'])
        m['edge'+k]=m[k].replace(/require\('(plan|transit|infra|scout)'\)/g,"require('edge$1')")
      m.edgeadaptive=change(m.edgeadaptive,'const live=crew.filter(c=>!c.spawning)','const live=crew.filter(c=>!c.spawning&&!c.memory.recalling)')
      m.edgeinfra=change(m.edgeinfra,'filter(c=>c.memory.infra)','filter(c=>c.memory.infra&&!c.memory.recalling)')
      m.edgescout=change(m.edgescout,'if(!c || c.spawning)','if(!c || c.spawning || c.memory.recalling)')
    }
    m.plan='module.exports='+JSON.stringify(p)
  })
  return race
}
module.exports={configure}
