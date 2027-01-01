'use strict'
// Coordinate only the interceptors on this front. Never give a walk order to
// a miner, a hauler, a medic already regrouping or a creep in another room.
const dist=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))
function shot(c,first,targets,force,score,state,book){
  const parts=c.getActiveBodyparts(RANGED_ATTACK),power=10*parts
  const hits=x=>Math.max(0,x.hits-(book[x.id]||0))
  const ready=targets.filter(x=>dist(c.pos,x.pos)<=3&&hits(x)>0)
  if(!ready.length)return false
  const high=x=>score(x)+(hits(x)<=power?3200:0)+(book[x.id]?2600:0)
  const target=ready.reduce((a,b)=>high(a)>=high(b)?a:b)
  const multi=x=>[10,10,4,1][dist(c.pos,x.pos)]*parts
  const spread=ready.reduce((n,x)=>n+Math.min(hits(x),multi(x)),0)
  // Never sacrifice a guaranteed kill just to spread chip damage.
  const mass=ready.length>1&&spread>power&&(multi(target)===power||hits(target)>power&&spread>=power*1.6)
  const status=mass?c.rangedMassAttack():c.rangedAttack(target)
  if(status!==OK)return false
  if(mass){
    state.mass++
    for(const x of ready)book[x.id]=(book[x.id]||0)+multi(x)
  }else book[target.id]=(book[target.id]||0)+power
  if(first!==target)state.switches++
  state.fired++
  return target
}
function exposure(pos,foes){
  let n=0
  for(const f of foes){
    const d=dist(pos,f.pos)
    if(d<=3)n+=f.ranged*10
    if(d<=1)n+=f.melee*30
  }
  return n
}
function step(c,live,force,prey,state,reserved){
  if(c.fatigue||!prey||!c.getActiveBodyparts(MOVE))return false
  const enemies=live.enemies.filter(x=>dist(c.pos,x.pos)<=5).map(x=>({pos:x.pos,
    melee:x.getActiveBodyparts(ATTACK),ranged:x.getActiveBodyparts(RANGED_ATTACK)}))
    .filter(a=>a.ranged||a.melee)
  if(!enemies.length||dist(c.pos,prey.pos)>4)return false
  const friends=force.filter(f=>f!==c&&!f.spawning&&f.room.name===c.room.name&&
    f.getActiveBodyparts(RANGED_ATTACK)&&dist(f.pos,c.pos)<=6)
  const incoming=exposure(c.pos,enemies)
  const outgoing=10*c.getActiveBodyparts(RANGED_ATTACK)
  const support=friends.reduce((n,f)=>n+(dist(f.pos,prey.pos)<=3?10*f.getActiveBodyparts(RANGED_ATTACK):0),0)
  // Stay in firing range when trading evenly. Kite when a single enemy
  // group can fire more volleys on us than we can return on one target.
  const danger=incoming>outgoing+support||incoming>=c.hits
  const occupied=new Set([...live.clients,...live.enemies,...friends].map(x=>x.pos.x+50*x.pos.y))
  const terrain=c.room.getTerrain()
  const cost=p=>{
    const d=dist(p,prey.pos)
    const fire=d<=3?outgoing:0
    const assist=friends.some(f=>dist(p,f.pos)<=2)?3:0
    return exposure(p,enemies)*(danger?2:1)-fire*1.4+Math.abs(d-3)*2-assist
  }
  let best=c.pos,low=cost(c.pos)
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
    const x=c.pos.x+dx,y=c.pos.y+dy,k=x+50*y
    if(x<1||x>48||y<1||y>48||(!dx&&!dy)||occupied.has(k)||reserved.has(c.room.name+'/'+k))continue
    const tile=terrain.get(x,y)
    if(tile&TERRAIN_MASK_WALL)continue
    const loss=cost({x,y})+(tile&TERRAIN_MASK_SWAMP?18:0)+1
    if(loss<low){best={x,y};low=loss}
  }
  if(best===c.pos){
    if(dist(c.pos,prey.pos)===3){state.held++;return true}
    return false
  }
  if(c.move(c.pos.getDirectionTo(best.x,best.y))!==OK)return false
  reserved.add(c.room.name+'/'+(best.x+50*best.y))
  if(exposure(best,enemies)<incoming)state.evaded++
  state.steps++
  return true
}
module.exports={dist,shot,exposure,step}
