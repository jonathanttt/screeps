'use strict'

// Route candidates and territorial use are separate decisions. A reserved
// transit room may be crossed, while its sources remain unavailable.
const routeLimit = 4
const sourceReach = 200
function type(name){
  const parts=/^[WE](\d+)[NS](\d+)$/.exec(name)
  if(!parts)return 'unknown'
  const x=+parts[1]%10,y=+parts[2]%10
  return x===5&&y===5?'center':x>=4&&x<=6&&y>=4&&y<=6?'keeper':'normal'
}
function passage(room,owner){
  if(!room)return {ok:false,reason:'unseen'}
  if(room.__transit)return {ok:room.safe,reason:room.reason}
  if(typeof room.find!=='function')return {ok:false,reason:'unseen'}
  if(room.controller?.owner&&!room.controller.my)return {ok:false,reason:'owned'}
  if(room.controller?.reservation?.username===owner)return {ok:true,reason:'own-reserve'}
  if(room.find(FIND_HOSTILE_STRUCTURES).some(o=>o.structureType===STRUCTURE_TOWER))return {ok:false,reason:'tower'}
  const attackers=room.find(FIND_HOSTILE_CREEPS).filter(c=>c.body?.some(p=>[ATTACK,RANGED_ATTACK].includes(p.type)))
  if(attackers.length)return {ok:false,reason:'armed'}
  return {ok:true,reason:room.controller?.reservation?'borrowed':'open'}
}
function route(home,target,known,owner){
  if(home===target)return {path:[home],reason:'home'}
  const queue=[[home]]
  while(queue.length){
    const path=queue.shift()
    if(path.length>=routeLimit)continue
    for(const next of Object.values(Game.map.describeExits(path.at(-1))||{})){
      if(path.includes(next)||['unknown','center'].includes(type(next)))continue
      if(next!==target&&!passage(known[next],owner).ok)continue
      if(next===target)return {path:[...path,next],reason:path.length>1?'borrowed':'adjacent'}
      queue.push([...path,next])
    }
  }
  return null
}
module.exports={type,passage,route,sourceReach}
