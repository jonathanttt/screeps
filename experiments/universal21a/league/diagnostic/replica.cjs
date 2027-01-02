'use strict'
// The only change allowed in a replay trial is its output directory.
// Keep the underlying match ID, player names and code hashes intact.
const path=require('node:path'),assert=require('node:assert/strict')
const variants=['Dry','DryWindow']
function folder(label,v,i){
  assert(/^check[1-9][0-9]?$/.test(label)&&variants.includes(v)&&[1,3,4,7].includes(i))
  return path.join(__dirname,'scratch','pursuit',label)
}
function spec(label,v,i){
  const root=folder(label,v,i),job=require('./pursuit-'+v+'-lock.json').find(j=>j.index===i)
  assert.equal(job.ticks,20000)
  return {key:label+'-'+job.id,script:'pursuit.cjs',args:['repeat',i,v,label],done:path.join(root,'results',job.id+'.json.gz')}
}
function jobs(){
  return variants.map(v=>spec('check1',v,1))
}
function drift(a,b,seat){
  const ledger=d=>d.frames.map(f=>[f.tick,f.scores[seat].upgrades,f.flow[seat].delivered,
    f.scores[seat].remoteHarvest,f.ledger[seat].liquid,f.ledger[seat].creepValue,f.ledger[seat].spawningValue,f.ledger[seat].builtValue])
  // Source IDs are allocated afresh by each engine instance. A target is
  // a room here. This does not certify identical source choice within it.
  const orders=d=>d.pursuit.orders.map(o=>[o.tick,o.role,o.target,o.cost])
  function first(x,y){
    for(let i=0;i<Math.max(x.length,y.length);i++)if(JSON.stringify(x[i])!==JSON.stringify(y[i]))
      return {n:i+1,tick:Math.min(x[i]?.[0]??Infinity,y[i]?.[0]??Infinity),a:x[i]??null,b:y[i]??null}
    return null
  }
  return {order:first(orders(a),orders(b)),sample:first(ledger(a),ledger(b))}
}
function compare(i,v,label){
  const {read}=require('../engine/score.cjs'),{run}=require('./capital-report.cjs')
  const j=require('./pursuit-'+v+'-lock.json').find(j=>j.index===i)
  const a=read(require('./pursuit.cjs').file(j.id)),b=read(spec(label,v,i).done)
  const rows=[a,b].map(d=>{
    const g=run(j,null,d)
    return {score:g.final.score,up:g.final.up,net:g.final.net,delivered:g.final.delivered,
      rival:g.rival,rivalScore:g.rivalScore,margin:g.margin,delay:g.delayed}
  })
  return {i,v,label,hash:j.hashes[j.seat],...drift(a,b,j.seat),rows}
}
module.exports={jobs,spec,folder,drift,compare}
if(require.main===module){
  if(process.argv[2]==='race')require('./fork-queue.cjs').queue([...require('./schedule-probe.cjs').jobs(),...jobs(),...require('./itinerary.cjs').jobs()],4).catch(e=>{console.error(e);process.exitCode=1})
  else if(process.argv[2]==='compare')console.log(JSON.stringify(jobs().map(({args:[,i,v,label]})=>compare(i,v,label))))
  else console.table(jobs().map(({key,args})=>[key,...args]))
}
