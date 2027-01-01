'use strict'
// A miner with no WORK can block the primary slot for its entire remaining
// lifetime. Preserve its last receipt and let it return carrying any cargo.
function screen(units,part,status,returnHome){
  for(let i=units.length-1;i>=0;i--){
    const c=units[i],m=c.memory
    if(c.spawning||m.role!=='rm'&&m.role!=='injured')continue
    if(c.getActiveBodyparts(part)>0){
      if(m.role==='injured'){
        m.role='rm'
        delete m.withdrawn
        status.restored++
      }
      continue
    }
    status.idle++
    if(!status.enabled)continue
    if(m.role==='rm'){
      status.relieved++
      m.role='injured'
      delete m.slot
      delete m._move
    }
    m.withdrawn=true
    units.splice(i,1)
    returnHome(c)
  }
}
module.exports=screen
