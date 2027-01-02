'use strict'
// Four-player research rule. Reconcile the previous tick before deciding.
// "Credit" uses the colony's own delivery receipts. It is an estimate, never
// an opponent's private ledger or the evaluator's post-match flow counter.
function update(s,now,own,receipts,costs){
  if(s.time===now)return s
  if(s.time!==now-1)s.missing=true
  s.time=now
  for(const [line,b] of Object.entries(receipts)){
    const old=s.lines[line]||0
    if(b.total>old){s.credit+=b.total-old;s.lines[line]=b.total}
  }
  const active={}
  for(const c of own){
    if(!c.spawning)continue
    const key='id:'+c.name
    active[key]=1
    if(s.born[key])continue
    const role=c.memory.role
    if(!['rm','rc','rv','intercept'].includes(role))continue
    const value=c.body.reduce((n,b)=>n+costs[b.type],0)
    if(role==='intercept')s.army+=value
    else s.field+=value
  }
  s.born=active
  if(s.missing){s.tight=false;return s}
  const t=now-1
  if(t>=8000&&t%500===0){
    s.balance=s.credit-s.field-s.army
    if(t===8000)s.first=s.balance
    const tight=s.balance<0||s.tight&&s.balance<600
    if(tight!==s.tight){s.switches++;s.at=t}
    s.tight=tight
  }
  if(s.tight)s.ticks++
  return s
}
function open(){
  return {time:0,lines:{},born:{},credit:0,army:0,field:0,tight:false,
    ticks:0,switches:0,tests:0,skips:0,redirects:0}
}
function record(own){
  return update(Memory.margin||=open(),Game.time,own,Memory.v13e?.outposts?.harbor||{},BODYPART_COST)
}
function choose(normal,sp,own,book,now){
  const s=Memory.margin
  if(!normal||!s?.tight)return normal
  s.tests++
  const choice=require('contest').pick(sp,own,book,now)
  if(!choice)s.skips++
  else if(choice!==normal)s.redirects++
  return choice
}
module.exports={record,choose,open,update}
