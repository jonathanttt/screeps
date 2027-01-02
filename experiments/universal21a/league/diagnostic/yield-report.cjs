'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {file,horizon}=require('./yield-run.cjs'),{arms,build}=require('./yield-build.cjs')
const {hash}=require('../four/map.cjs'),{balance}=require('./room-cash.cjs')
const slot=8000
function extract(index){
  const {r,job}=require('./pursuit.cjs').build(index,'Charter')
  const group={index,home:job.home,seed:job.seed,seat:job.seat,slot,horizon}
  const variants=[...arms,'Dry']
  if(index===7)variants.push('Audit')
  const rows=variants.map(arm=>{
    const s=JSON.parse(fs.readFileSync(file(index,slot,arm),'utf8'))
    for(const [k,v] of Object.entries(group))assert.equal(s[k],v,k)
    assert.equal(s.arm,arm)
    assert.equal(s.code,hash(build(r.modules[job.seat],arm)))
    assert.equal(s.endTime,slot+horizon+1)
    assert.equal(s.engine,'4.4.3')
    assert.deepEqual(s.versions,r.players.map(p=>p.version))
    assert.deepEqual(s.frames.map(f=>f.t),Array.from({length:31},(_,i)=>i*50))
    const accounts=balance(s),a=accounts[s.seat],p=s.probe
    const prices={}
    for(const o of s.orders)prices[o.role]=(prices[o.role]||0)+o.price
    assert.equal(Object.values(prices).reduce((a,b)=>a+b,0),a.spawn)
    // The first reference run did not retain valid nominal body counts.
    // Use engine events and matched confirmed purchases for all arms.
    if(p.nominal)assert(p.ready>=p.dry&&p.work>=p.ready)
    assert.equal(p.orders,p.haul+p.sink)
    const {local,delivered,spawn,other,upgrades,net,army,lost,loss,regen,crossing,
      correction,change,decay,residual}=a
    if(s.reload)assert.equal(s.reload.all,accounts[s.seat].picks.ctrl)
    return {arm,workers:s.orders.filter(o=>o.role==='u').map(o=>o.t),reload:s.reload,code:s.code,digest:s.digest,local,delivered,spawn,other,upgrades,net,army,lost,loss,regen,crossing,
      correction,change,decay,residual,prices,probe:{unconfirmed:p.unconfirmed||0,orders:p.orders,haul:p.haul,sink:p.sink,busy:p.busy,c:p.c||0,u:p.u||0},
      rivals:accounts.filter(b=>b!==a).map(({version,upgrades,net,decay,residual})=>({version,upgrades,net,decay,residual}))}
  })
  assert.equal(new Set(rows.map(x=>x.digest)).size,1)
  const reference=rows.filter(x=>['Base','Repeat','Audit'].includes(x.arm))
  assert(reference.every(x=>x.code===rows[0].code))
  const reload=rows.filter(x=>x.reload&&(reference.includes(x)||x.arm==='Dry'))
  assert(reload.some(x=>x.arm==='Dry')&&reload.filter(x=>x.arm!=='Dry').length>=2)
  return {...group,rows:rows.slice(0,arms.length),reload}
}
function summary(groups){
  return groups.flatMap(g=>g.rows.map(a=>({i:g.index,arm:a.arm,bids:a.probe.orders,
    c:a.probe.c||0,u:a.probe.u||0,up:a.upgrades,net:a.net,mine:a.loss.mine,ctrl:a.loss.ctrl,
    lost:a.lost,delivered:a.delivered,change:a.change,corr:a.correction,error:a.residual})))
}
if(require.main===module){
  const groups=(process.argv.length>2?process.argv.slice(2).map(Number):[7,4]).map(extract)
  console.table(summary(groups))
  if(process.argv.length===2)fs.writeFileSync(path.join(__dirname,'yield-results.json'),JSON.stringify(groups)+'\n')
}
module.exports={extract,summary}
