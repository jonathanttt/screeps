'use strict'
// Predict only the value exposed by a worker we actually observed on a source.
// This is a ranking proxy for denial, never a credit against our own bills.
function quote(x){
  if(!x||!x.mining||x.work<1||x.age<0||x.age>45||x.samples<5||
     x.armed||x.occupied||x.overlap||x.blocked||!(x.hp>0))return 0
  const remaining=x.ttl-x.age-x.travel-Math.ceil(x.hp/10)
  if(remaining<=0)return 0
  const window=Math.min(120,remaining)
  const reliability=Math.min(1,x.samples/30)*(x.dry ? .35 : 1)
  const exposure=.8*Math.min(10,2*x.work)*window
  return Math.floor(exposure*reliability-200-x.travel)
}
function sight(b,target,now){
  if(!target){delete b.post;return}
  const work=target.getActiveBodyparts(WORK)
  if(!work||target.getActiveBodyparts(HEAL)||!target.pos.findInRange(FIND_SOURCES,1).length){
    delete b.post
    return
  }
  const v=b.post
  const same=v&&v.id===target.id&&now-v.time<=4
  b.post={id:target.id,work,hp:target.hits,ttl:target.ticksToLive,time:now,
    samples:same?v.samples+1:1}
}
function pick(sp,own,book,now){
  const covered=new Set()
  for(const c of own){
    if(c.memory.role!=='intercept'||!c.spawning&&c.ticksToLive<=65)continue
    if(!c.spawning&&!c.getActiveBodyparts(RANGED_ATTACK))continue
    covered.add(c.memory.target)
    if(!c.spawning)covered.add(c.room.name)
  }
  let best=0,choice
  for(const [name,b] of Object.entries(book)){
    const p=b.post
    if(!p)continue
    const dist=Game.map.getRoomLinearDistance(sp.room.name,name)
    const bid=quote({...p,mining:true,age:now-p.time,
      travel:6+Math.max(0,dist-1)*50+35,
      dry:b.hitsOnBuy!=null&&b.hits===b.hitsOnBuy,
      armed:b.guards>0,occupied:b.protected,overlap:covered.has(name),blocked:b.until>now})
    if(bid>best){best=bid;choice=name}
  }
  return choice
}
module.exports={quote,sight,pick}
