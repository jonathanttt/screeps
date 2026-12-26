'use strict'
const assert=require('node:assert/strict')

// Replacement for the military actor only. Economic dispatch, room
// selection and the three starting positions are supplied by the arena.
function campaign(sp,homes,places,s,own){
  const now=Game.time,home=sp.room.name
  const book=Memory.counterRooms||(Memory.counterRooms={})
  const watch=Memory.v13eStatus?.remote?.target||null
  const status=s.counter={watch,priority:null,mode:'wait',shots:0,protected:0,retasks:0,retreats:0}
  const team=own.filter(c=>c.memory.block)
  const scouts=team.filter(c=>c.memory.role==='recon')
  const force=team.filter(c=>c.memory.role==='intercept')
  const parts=(x,t)=>x.getActiveBodyparts(t)
  const power=x=>parts(x,RANGED_ATTACK)+2*parts(x,ATTACK)
  const freight=x=>x.store.energy||0
  const value=x=>parts(x,WORK)*160+parts(x,CARRY)*28+freight(x)
  const names=[...new Set([...places,...Object.values(Game.map.describeExits(home)||{}),
    ...Object.keys(Game.rooms),...Object.keys(book),watch])].filter(n=>n&&n!==home&&!homes.includes(n))
  const bids=[],visible={}
  for(const name of names){
    const a=book[name]||(book[name]={seen:-10000,trade:-10000,risk:-10000,traffic:0,enemy:0,closed:false})
    const room=Game.rooms[name]
    const clients=own.filter(c=>!c.spawning&&c.memory.remote&&['rm','rc'].includes(c.memory.role)&&
      c.room.name===name)
    if(room){
      a.seen=now
      a.closed=!!(room.controller?.owner||room.controller?.safeMode)
      if(a.closed)continue
      const enemies=room.find(FIND_HOSTILE_CREEPS).filter(c=>!c.spawning)
      visible[name]={enemies,clients}
      const traffic=enemies.reduce((sum,c)=>sum+value(c),0)
      const threat=enemies.reduce((sum,c)=>sum+power(c),0)
      if(traffic){a.trade=now;a.traffic=traffic}
      if(threat){a.risk=now;a.enemy=threat}
    }
    if(a.closed)continue
    const asset=clients.reduce((n,c)=>n+value(c),0)
    const exposed=watch===name||clients.length>0
    const danger=exposed&&now-a.risk<130
    const traffic=Math.max(0,a.traffic-5*(now-a.trade))
    const tag=danger||exposed?'escort':'raid'
    const score=danger?3000+asset+traffic:traffic+(exposed&&asset>200?350:0)
    const required=danger?Math.min(5,a.enemy+1):traffic>=220||asset>200?1:0
    const units=force.filter(c=>c.memory.target===name&&(c.spawning||c.ticksToLive>80))
    const assigned=units.reduce((n,c)=>n+parts(c,RANGED_ATTACK),0)
    if(required>assigned&&units.length<2&&score>=120)bids.push({name,score,tag,danger,required})
  }
  bids.sort((a,b)=>b.score-a.score)
  const survey=()=>names.filter(n=>!book[n].closed).sort((a,b)=>{
    const cost=n=>book[n].seen+900*Number(scouts.some(c=>c.memory.target===n))-100*Number(n===watch)
    return cost(a)-cost(b)
  })[0]
  const travel=(c,name)=>{
    if(!name)return true
    if(c.room.name===name&&c.pos.x>0&&c.pos.x<49&&c.pos.y>0&&c.pos.y<49)return false
    c.moveTo(new RoomPosition(25,25,name),{range:19,maxOps:7000,reusePath:6,costCallback:(n,costs)=>{
      if(n!==home&&(homes.includes(n)||book[n]?.closed)){
        for(let i=0;i<50;i++){
          costs.set(i,0,255);costs.set(i,49,255);costs.set(0,i,255);costs.set(49,i,255)
        }
      }
      return costs
    }})
    return true
  }
  for(const c of scouts){
    if(c.spawning)continue
    const m=c.memory
    if(!book[m.target]||book[m.target].closed||now-book[m.target].seen<10||now>=m.until){
      m.target=survey();m.until=now+180
    }
    travel(c,m.target)
  }
  // Protect a contested shipment before tying up another Spawn cycle.
  // Don't take a unit off an active fight to pursue transient traffic.
  for(const c of force){
    if(c.spawning||!parts(c,RANGED_ATTACK))continue
    const m=c.memory,a=book[m.target]
    const busy=a&&!a.closed&&(now-a.risk<40||now-a.trade<50)
    const redirect=bids.findIndex(b=>b.name!==m.target&&(b.danger||!a||a.closed||now-a.trade>120))
    if(!busy&&redirect>=0&&(!m.lock||m.lock<=now||a?.closed)){
      m.target=bids.splice(redirect,1)[0].name
      m.lock=now+130
      status.retasks++
    }
    if(!book[m.target]||book[m.target].closed){travel(c,home);continue}
    if(travel(c,m.target))continue
    const current=visible[m.target]
    if(!current)continue
    const distance=x=>c.pos.getRangeTo(x)
    const clients=current.clients.slice().sort((a,b)=>value(b)-value(a))
    const foes=current.enemies.filter(x=>power(x)||value(x))
    const nearClient=x=>clients.some(q=>q.pos.getRangeTo(x)<=5)
    const rank=x=>Number(power(x)>0)*(nearClient(x)?5000:1800)+
      Math.min(1150,value(x))-distance(x)*75-Math.ceil(x.hits/10)
    foes.sort((a,b)=>rank(b)-rank(a))
    const shot=foes.find(x=>distance(x)<=3)
    if(shot&&c.rangedAttack(shot)===OK)status.shots++
    if(clients.some(q=>distance(q)<=3))status.protected++
    const melee=foes.filter(x=>parts(x,ATTACK)&&distance(x)<=2)
    if(melee.length){
      const escape=PathFinder.search(c.pos,melee.map(x=>({pos:x.pos,range:3})),
        {maxRooms:1,maxOps:120,flee:true,swampCost:10})
      const step=escape.path[0]
      if(step&&step.x&&step.y&&step.x<49&&step.y<49){
        c.move(c.pos.getDirectionTo(step));status.retreats++
      }
      continue
    }
    // Chase damaged enemy shooters, screen miners, then deny opposing income.
    const prey=foes[0]
    if(prey&&(!clients.length||distance(prey)<=7||nearClient(prey))){
      if(distance(prey)>2)c.moveTo(prey,{range:2,reusePath:1,maxRooms:1})
    }else if(clients.length){
      if(distance(clients[0])>2)c.moveTo(clients[0],{range:2,reusePath:2,maxRooms:1})
    }else{
      const src=c.pos.findClosestByRange(FIND_SOURCES)
      if(src&&distance(src)>3)c.moveTo(src,{range:3,maxRooms:1,reusePath:6})
    }
  }
  const next=force.length<4?bids[0]:null
  const dest=next?.name||(scouts.length<2?survey():null)
  if(!dest)return
  status.priority=dest
  status.mode=next?.danger?'defend':next?.tag||'survey'
  if(now<240||sp.spawning||s.j.due||s.j.floor)return
  const local=own.filter(c=>!c.spawning&&!c.memory.remote&&c.room.name===home)
  if(!['m','c'].every(role=>local.some(c=>c.memory.role===role)))return
  const tag=next?.tag||'recon'
  const n=Math.min(Math.floor(sp.room.energyCapacityAvailable/200),next?.danger?3:2)
  const body=next?Array.from({length:n},()=>[MOVE,RANGED_ATTACK]).flat():[MOVE]
  const cost=next?n*200:50
  require('leanBank').bid(cost)
  if(!cost||sp.room.energyAvailable<cost)return
  const role=next?'intercept':'recon',name='counter-'+now
  const memory={role,block:true,target:dest,v21i:tag,until:now+180,lock:now+70}
  if(sp.spawnCreep(body,name,{memory})!==OK)return
  s.orders.push({tick:now,name,role,tag,cost,target:dest,victim:null})
  s.reason=tag
  Memory.v13e.lastSpawn=now
}

function install(modules){
  assert.equal(typeof modules.block,'string','Expected a Block military module')
  modules.block="'use strict'\nmodule.exports=("+campaign.toString()+")"
  return modules
}
module.exports={install}
