'use strict'
// A receipt belongs to a room. A unit is charged to its birth assignment,
// even if it later moves. Only enter the paid ledger after engine confirmation.
function confirm(state,a){
  if(!['rm','rc','rv'].includes(a.role))return
  const book=state.pivot||={rooms:{},offers:0,changes:0,paid:[]}
  const r=book.rooms[a.room]||={first:a.at,paid:0}
  r.paid+=a.cost
  const f=book.last
  if(f&&f.t===a.at&&f.to===a.room&&f.role===a.role&&f.line===a.line)
    book.paid.push({...f,cost:a.cost})
}
function select(choose,bids,credit,state,now,energy){
  const normal=choose(bids,credit),book=state.pivot
  if(!normal||!book||normal.restore||normal.reason==='advance')return normal
  const prior=book.rooms[normal.room],origin=state.rooms[normal.room]
  if(!origin||!prior||now-prior.first<1500||origin.back>=prior.paid||
    (origin.last!=null&&now-origin.last<=1500))return normal
  book.offers++
  const alternate=choose(bids.filter(b=>{
    const r=state.rooms[b.room]
    return b.room!==normal.room&&r?.back>0&&now-r.last<=300&&b.charge<=energy
  }),credit)
  if(!alternate)return normal
  book.changes++
  book.last={t:now,from:normal.room,to:alternate.room,role:alternate.role,line:alternate.line,
    original:normal.charge,paid:prior.paid,back:origin.back,fresh:now-state.rooms[alternate.room].last}
  return alternate
}
module.exports={confirm,select}
