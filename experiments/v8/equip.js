// Called once in the adaptive strategy's module scope. Roster fields
// are stable assignment keys, even when an empty truck changes routes.
module.exports=function equip(roster,design){
  for(const job of roster){
    const field=design[job.field]
    const secondary=job.role==='m'&&job.slot===(job.field<2?2:1)
    const shape=job.role==='c'?field.truck:secondary?field.complement:null
    if(shape)job.body=Array.from(shape,s=>({W:WORK,C:CARRY,M:MOVE})[s])
  }
}
