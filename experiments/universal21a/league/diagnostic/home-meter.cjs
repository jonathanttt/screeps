'use strict'
const fs=require('node:fs'),path=require('node:path')
function region(o,mines,ctrl){
  const near=([x,y],r)=>Math.max(Math.abs(o.x-x),Math.abs(o.y-y))<=r
  return mines.some(p=>near(p,2))?'mine':near(ctrl,4)?'ctrl':'other'
}
function meter(job,dir=path.join(__dirname,'scratch','pursuit')){
  const history=[],seat=job.seat,home=job.home
  let past=new Map()
  const bins={mine:0,ctrl:0,other:0},peak={...bins}
  const loss={...bins},count={home:0,loaded:0,edge:0,out:0,outQty:0,returned:0,returnedQty:0,
    rcToU:0,rcToPool:0,cToU:0,cToPool:0}
  const file=path.join(dir,job.id+'.meter.json')
  return ({result,all,tick,owner,C,mem,logs})=>{
    const j=result.rooms.indexOf(home),ctrl=result.controllers[j],mines=result.coords[j]
    const current=new Map(),stock={mine:0,ctrl:0,other:0}
    for(const o of all){
      if(o.room===home&&o.type==='energy'&&o.energy>0){
        const key=region(o,mines,ctrl)
        stock[key]+=o.energy
        // Estimated next-tick decay. Pickup, expiry or a fresh drop before
        // the decay phase may change the amount. Not an exact debit.
        loss[key]+=Math.ceil(o.energy/C.ENERGY_DECAY)
      }
      if(o.type!=='creep'||owner(o)!==seat||o.spawning)continue
      const role=mem[seat].creeps[o.name]?.role
      const a={role,home:o.room===home,load:o.store?.energy||0}
      current.set(o._id,a)
      if(role==='rc'){
        const b=past.get(o._id)
        if(a.home){
          count.home++
          if(a.load)count.loaded++
          if(o.x===0||o.x===49||o.y===0||o.y===49)count.edge++
          if(b&&!b.home&&a.load){count.returned++;count.returnedQty+=a.load}
        }else if(b?.home&&a.load){count.out++;count.outQty+=a.load}
      }
      // The standard cost observer counts upgrader WORK at the action boundary.
    }
    for(const {event,objectId,data} of JSON.parse(logs[j]||'[]')){
      if(event!==C.EVENT_TRANSFER||data.resourceType!==C.RESOURCE_ENERGY)continue
      const from=past.get(objectId)?.role,to=past.get(data.targetId)?.role
      if(!['rc','c'].includes(from))continue
      if(to==='u'||to==='w')count[from+'ToU']+=data.amount
      else if(!to)count[from+'ToPool']+=data.amount
    }
    past=current
    for(const k of Object.keys(stock)){bins[k]+=stock[k];peak[k]=Math.max(stock[k],peak[k])}
    if(tick%500===0){
      const row={tick,stock,peak:{...peak},mean:Object.fromEntries(Object.keys(bins).map(k=>[k,Math.round(bins[k]/tick)])),
        decayEstimate:{...loss},stayTicks:mem[seat].stayTicks||0,...count}
      history.push(row)
      fs.writeFileSync(file,JSON.stringify({job,history})+'\n')
      if(tick===job.ticks)result.homeMeter=history
    }
  }
}
module.exports={meter,region}
