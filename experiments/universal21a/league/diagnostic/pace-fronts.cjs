'use strict'
const assert=require('node:assert/strict'),path=require('node:path')
const {read}=require('../engine/score.cjs')
const {validate}=require('../four/publish.cjs')
// Inspect production by room, without assigning a causal effect to contact.
// Two mines may be worked independently and a hauling route may change.
function fronts(d,i){
  assert.equal(d.frames.length,401)
  const periods=[0,200].map(k=>{
    const end=d.frames[k+200],old=k?d.frames[k]:null
    const diff=get=>get(end)-(old?get(old):0)
    const totals={remote:diff(f=>f.scores[i].remoteHarvest),back:diff(f=>f.flow[i].delivered),rooms:{}}
    for(const [r,name] of d.rooms.entries()){
      if(r===d.players[i].room)continue
      const stock=d.players.map((_,p)=>diff(f=>f.scores[p].rooms[name]||0))
      assert(stock.every(n=>n>=0))
      totals.rooms[name]={own:stock[i],other:stock.map((n,p)=>p===i?0:n),
        reserve:0,rival:0,armed:0,miners:0,both:0}
    }
    for(let t=k+1;t<=k+200;t++){
      const f=d.frames[t]
      assert.equal(f.tick,t*50)
      const miners=new Set(),guards=new Set()
      for(const [p,r,,,role] of f.creeps){
        if(p===i&&role==='rm')miners.add(r)
        if(p!==i&&role==='intercept')guards.add(r)
      }
      for(const [r,name] of d.rooms.entries()){
        const a=totals.rooms[name]
        if(!a)continue
        if(f.holders[r]===i)a.reserve++
        else if(f.holders[r]>=0)a.rival++
        if(guards.has(r))a.armed++
        if(miners.has(r)){
          a.miners++
          if(guards.has(r))a.both++
        }
      }
    }
    assert.equal(Object.values(totals.rooms).reduce((n,r)=>n+r.own,0),totals.remote)
    return totals
  })
  const [a,b]=periods
  const rooms=d.rooms.flatMap((room,index)=>{
    const start=a.rooms[room],late=b.rooms[room]
    if(!start||!(start.own||late.own||start.miners||late.miners))return []
    const byRival=late.other.map((n,j)=>({version:d.players[j].version,before:start.other[j],after:n,seat:j}))
      .filter(x=>x.seat!==i).sort((x,y)=>y.after-x.after||y.before-x.before)
    const strip=({other,...row})=>row
    return [{room,index,start:strip(start),late:strip(late),byRival}]
  }).sort((x,y)=>x.late.own-x.start.own-(y.late.own-y.start.own))
  return {seed:d.seed,rotation:d.rotation,seat:i,version:d.players[i].version,watch:d.roles.indexOf(i),
    home:d.rooms[d.players[i].room],income:[a.back,b.back],harvest:[a.remote,b.remote],rooms}
}
function report(){
  const rows=[]
  for(const job of require('./pace-lock.json')){
    const d=read(path.join(__dirname,'results',job.id+'.json.gz'))
    validate(job,d,true)
    for(const i of d.roles)rows.push(fronts(d,i))
  }
  return rows
}
if(require.main===module)require('./pool.cjs').saveOnce('pace-fronts.json',report())
module.exports={fronts,report}
