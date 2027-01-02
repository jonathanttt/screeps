'use strict'
const {update,pick}=require('beacon')
function observe(){
  const a=Memory.beacon||={intel:{},start:Game.time,next:0,visits:0,sent:0,closed:0}
  const age=Game.time-a.start+1
  for(const room of Object.values(Game.rooms)){
    const c=room.controller
    if(!c?.owner||c.my)continue
    const id='p:'+c.owner.username
    update(a.intel,id,c.level,c.progress||0,age,CONTROLLER_LEVELS)
    if(a.intel[id])Object.assign(a.intel[id],{name:room.name,safe:Game.time+(c.safeMode||0)})
  }
  a.first=pick(a.intel,age)
  return a
}
function carrier(enemies){
  const seen=new Set()
  for(const c of enemies)if((c.store?.energy||0)>=70)seen.add('p:'+c.owner.username)
  return seen.size===1?[...seen][0]:null
}
function choose(book,a,rank){
  const old=rank(book)
  // Keep the original opportunity requirement and all its exclusions.
  // Only break a tie in strategic priority when a second legal bid exists.
  if(!old||!a.first||book[old].carrier===a.first)return {old,target:old}
  const target=rank(Object.fromEntries(Object.entries(book).filter(([,b])=>b.carrier===a.first)))
  return {old,target:target||old}
}
function patrol(c,scouts,now,home){
  const a=Memory.beacon
  if(!a)return false
  let route=a.route
  if(route&&(Game.rooms[route.goal]||now>=route.until||!scouts.some(s=>s.name===route.name))){
    if(Game.rooms[route.goal]?.controller?.owner)a.visits++
    delete a.route
    route=null
  }
  if(!route&&now>=a.next&&scouts.filter(s=>!s.spawning).length>=2&&c.ticksToLive>180){
    const refs=Object.values(a.intel).filter(q=>q.safe>now+180&&now-a.start+1-q.at>=900)
    const target=refs.sort((l,r)=>l.at-r.at)[0]
    if(target){
      a.route=route={goal:target.name,until:now+165,name:c.name}
      a.sent++
      a.next=now+450
    }
  }
  if(!route||route.name!==c.name)return false
  const goal=route.goal
  // No attack order, no additional creep. Avoid other known bases on
  // the way. On first sight, restore the normal exploration policy.
  const status=c.moveTo(new RoomPosition(25,25,goal),{range:23,reusePath:7,maxOps:7000,
    costCallback:(name,grid)=>name!==goal&&name!==home&&name!==c.room.name&&
      Memory.counterRooms?.[name]?.closed?false:grid})
  if(status===ERR_NO_PATH){delete a.route;a.closed++;return false}
  return true
}
module.exports={observe,carrier,choose,patrol}
