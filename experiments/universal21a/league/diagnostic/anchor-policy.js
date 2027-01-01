'use strict'
// A disabled miner should not claim a berth. Its former route must still
// compete against the option of using the installed haulers elsewhere.
function verdict(lane){
  if(lane.age>300)return 'normal'
  if(lane.unsafe||lane.foreign||lane.brake)return 'pause'
  // Require receipts on this source. Do not substitute a rich sister mine.
  const recent=lane.last!=null&&lane.now-lane.last<=Math.max(200,2*lane.cycle)
  if(recent&&lane.capacity>=150&&lane.gain>0)return 'restore'
  return lane.age<160?'pause':'normal'
}
function record(s,c,now){
  const m=c.memory
  if(!m.line||m.anchorAt)return
  m.anchorAt=now
  s.loss[m.line]={at:now}
  s.last={at:now,room:m.target,action:'injured'}
}
function price(s,groups,bids,state,now){
  for(const [line,a] of Object.entries(s.loss)){
    const age=now-a.at
    if(age>300){delete s.loss[line];continue}
    for(const [name,g] of Object.entries(groups)){
      const l=g.all.find(l=>l.source.id===line)
      if(!l)continue
      if(l.d.work>0){delete s.loss[line];break}
      const bid=bids.find(x=>x.line===line&&x.role==='rm')
      const action=verdict({now,age,cycle:l.d.cycle,capacity:l.d.capacity,foreign:g.info.foreign,
        last:state.harbor?.[line]?.last,unsafe:!g.reach||l.avoid||g.risk||g.info.until,
        brake:g.info.brake>now,gain:bid?.gain})
      if(action==='pause'){
        l.avoid=true
        // No new outbound orders while the line is paused.
        for(let j=bids.length-1;j>=0;j--)if(bids[j].line===line)bids.splice(j,1)
      }else if(action==='restore'){
        bid.rank+=450
        bid.restore=true
      }
      if(a.action!==action){
        a.action=action
        if(action!=='normal'){
          s[action]++
          s.last={at:now,room:name,action}
        }
      }
      break
    }
  }
}
// Use the normal package planner for renewals. The attack bid is reserved
// for contested neutral ore and cannot displace an existing claim order.
function dispute(ctx){
  const {name,now,info,room,bids,all}=ctx
  const s=Memory.control
  if(!room||info.reserved||now-(s.held[name]??-1000)<180||
    !all.some(l=>l.d.contested)||bids.some(x=>x.room===name&&x.role==='rv'))return
  const foes=room.find(FIND_HOSTILE_CREEPS)
  if(!all.some(l=>l.d.miners&&!l.avoid&&foes.some(c=>c.getActiveBodyparts(WORK)&&
      c.pos.inRangeTo(l.source.x,l.source.y,1))))return
  require('control').book(ctx)
}
function confirm(s,a){
  if(a.reason==='control'){
    s.paid++
    s.rest[a.room]=a.at+500
    s.last={at:a.at,room:a.room,action:'claim'}
  }else if(a.restore){
    s.rescues++
    delete s.loss[a.line]
    s.last={at:a.at,room:a.room,action:'rescue'}
  }
}
module.exports={verdict,record,price,dispute,confirm}
