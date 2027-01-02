'use strict'
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const {patch}=require('./convert-build.cjs'),{file}=require('./convert-run.cjs')
const {hash}=require('../four/map.cjs'),{summarize}=require('./convert-report.cjs')
const {plan}=require('./sortie-report.cjs')
const slot=10000,horizon=750,arms=['Observe','Recon']
function tasks(arm){
  assert(arms.includes(arm)||arm==='OneOrder')
  return (arm==='OneOrder'?[7]:[7,5]).map(i=>({script:'convert-run.cjs',key:'Intel-'+i+'-'+arm,args:[i,slot,arm],done:file(i,slot,arm)}))
}
function report(index,partial,order=false){
  const {specs,players,seat,home}=plan(index)
  const {r}=require('./pursuit.cjs').build(index,'Long')
  const rivals=r.players.map((p,i)=>({home:r.world.rooms[p.room],version:players[i].version})).filter((_,i)=>i!==seat)
  const rows=[]
  for(const arm of (order?['Recon','OneOrder']:arms)){
    const dest=file(index,slot,arm)
    if(partial&&!fs.existsSync(dest))continue
    const raw=JSON.parse(fs.readFileSync(dest))
    const code=hash(patch(r.modules[seat],arm))
    const {initial,stats}=summarize(raw,{...specs[0],horizon,arm,code})
    const {rooms,started,seen,expired,lost,job}=raw.intel
    assert.equal(started,seen+expired+lost+Number(!!job))
    if(arm==='Observe')assert.equal(started,0)
    for(const [name,x] of Object.entries(rooms)){
      assert(rivals.some(p=>p.home===name))
      assert(x.time>slot&&x.time<=slot+horizon)
    }
    const intel=rivals.map(o=>({...o,reading:rooms[o.home]||null}))
    const scoutCost=raw.orders.filter(o=>o.role==='recon').reduce((n,o)=>n+o.price,0)
    rows.push({arm,initial,code,started,seen,expired,lost,pending:!!job,intel,scoutCost,
      paid:raw.sortie.paid,orderDifferences:raw.sortie.mismatches||[],coverage:Object.keys(rooms).length,army:stats.army,net:stats.net,delivered:stats.delivered,up:stats.upgrades})
  }
  if(rows.length===2)assert.equal(rows[0].initial,rows[1].initial)
  return {index,home,seed:specs[0].seed,digest:specs[0].digest,slot,horizon,rows}
}
if(require.main===module){
  const opts=process.argv.slice(2)
  if(opts[0]==='run')require('./fork-queue.cjs').queue(tasks(opts[2]),1,+opts[1]).catch(e=>{console.error(e);process.exitCode=1})
  else{
    const partial=opts.includes('--partial'),order=opts.includes('--order'),g=order?[report(7,partial,true)]:[5,7].map(i=>report(i,partial))
    if(!partial)fs.writeFileSync(path.join(__dirname,order?'one-order.json':'recon-results.json'),JSON.stringify(g)+'\n')
    for(const h of g)for(const r of h.rows)
      console.log(h.home,r.arm,r.started,r.coverage,r.seen,r.lost,r.scoutCost,r.net,r.up)
  }
}
module.exports={tasks,report}
