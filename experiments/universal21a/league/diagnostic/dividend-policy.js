'use strict'
// This is a spending ceiling, not a simulator wallet. Never credit
// uncollected mining, or reduce the cost of an order for a creep that died.
function review(s,now,outposts,orders,installed,emergency){
  if(!s.level)s.level=8
  if(s.level===14||s.next>now)return s.level
  s.next=now+25
  let paid=0,recent=0,large=0
  for(const o of orders){
    if(o.role!=='intercept')continue
    paid+=o.cost
    if(now-o.tick<=1200){
      if(o.cost>=700)recent++
      if(o.cost>=900)large++
    }
  }
  const delivered=outposts?.delivered||0
  const surplus=delivered-(outposts?.spent||0)-paid
  const budget=Math.max(0,Math.floor(surplus/4))
  const gain=s.last==null?0:delivered-s.last
  if(s.at==null||now-s.at>=600){
    if(s.at!=null)s.flow=gain/(now-s.at)
    s.last=delivered;s.at=now
  }
  Object.assign(s,{budget,recent,large})
  if(emergency||installed<s.level||!(s.flow>=6)||recent<2)return s.level
  if(s.level===8&&budget>=12000){
    s.level=12;s.first=now
  }else if(s.level===12&&budget>=18000&&large>=1){
    s.level=14;s.second=now
  }
  return s.level
}
function target(level,installed){
  if(level<4)return level<2?0:level===2?5:8
  const v=Memory.v13e,orders=Memory.v21i?.orders||[]
  const mode=Memory.v13eStatus?.decision?.mode
  const emergency=['rebuild','emergency','recover'].includes(mode)||Memory.v13eStatus?.wartime?.blockRemote
  return review(Memory.dividend||={},Game.time,v?.outposts,orders,installed,emergency)
}
module.exports={target,review}
