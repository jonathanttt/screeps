'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {slot,horizon}=require('./skim-run.cjs'),{routes,build}=require('./route-build.cjs')
const {file}=require('./convert-run.cjs'),{hash}=require('../four/map.cjs')
const {balance}=require('./room-cash.cjs')
const sum=o=>Object.values(o).reduce((a,b)=>a+b,0)
function median(data){
  const a=data.slice().sort((a,b)=>a-b),k=Math.floor(a.length/2)
  return !a.length?null:a.length%2?a[k]:(a[k-1]+a[k])/2
}
function group(loops){
  const cat=(key,fn)=>Object.fromEntries([...new Set(loops.map(l=>l[key]))].map(v=>[v,fn(loops.filter(l=>l[key]===v))]))
  const med=items=>({n:items.length,ticks:median(items.map(l=>l.ticks)),
    empty:median(items.map(l=>sum(l.empty))),loaded:median(items.map(l=>sum(l.loaded))),
    over:median(items.map(l=>l.stepsOverMinimum)),cargo:median(items.map(l=>l.cargo))})
  return {all:med(loops),bySource:cat('source',med),byDestination:cat('destination',med)}
}
function inspect(raw,job,expected,arm,ref){
  const {index,seat,seed,home}=job
  const control=ref.rows[0]
  const spec={index,slot,horizon,arm,seat,seed,home,code:expected,digest:ref.digest,engine:'4.4.3',initial:control.initial,endTime:slot+horizon+1}
  for(const [k,v] of Object.entries(spec))assert.equal(raw[k],v,k)
  assert.equal(arm==='Keep',expected!==control.code)
  assert.deepEqual(raw.frames.map(f=>f.t),Array.from({length:horizon/50+1},(_,i)=>i*50))
  if(arm!=='Keep')assert.equal(raw.declines,0)
  const cash=balance(raw)[seat]
  const {covered,vehicles,all,loops,hotspots}=raw.trips
  assert.equal(covered,sum(all.loaded)+sum(all.empty))
  assert.equal(all.empty.steps,all.returnMoves)
  const points=raw.frames.at(-1).stats
  const gap=points[seat].upgrades-Math.max(...points.filter((_,i)=>i!==seat).map(r=>r.upgrades))
  return {arm,code:raw.code,covered,vehicles,all,hotspots,declines:raw.declines,
    cycles:group(loops),cash,gap}
}
function report(index,partial){
  const {job,r}=require('./pursuit.cjs').build(index,'Long')
  const ref=require('./sortie-results.json').find(g=>g.index===index)
  const rows=[]
  for(const arm of routes){
    const dest=file(index,slot,arm)
    if(partial&&!fs.existsSync(dest))continue
    rows.push(inspect(JSON.parse(fs.readFileSync(dest)),job,hash(build(r.modules[job.seat],arm)),arm,ref))
  }
  return {index,seed:job.seed,home:job.home,slot,horizon,digest:ref.digest,rows}
}
function tasks(i,arms){
  assert([5,7].includes(i)&&arms.length&&arms.every(a=>routes.includes(a)))
  return arms.map(arm=>({key:'Trip-'+i+'-'+arm,script:'skim-run.cjs',args:[i,arm],done:file(i,slot,arm)}))
}
if(require.main===module){
  const [task,lane,i,...arms]=process.argv.slice(2)
  if(task==='run')require('./fork-queue.cjs').queue(tasks(+i,arms),1,+lane).catch(e=>{console.error(e);process.exitCode=1})
  else{
    const partial=task==='--partial'
    const data=[7,5].map(index=>report(index,partial))
    if(!partial)fs.writeFileSync(path.join(__dirname,'route-results.json'),JSON.stringify(data)+'\n')
    for(const d of data)for(const x of d.rows)
      console.log(d.home,x.arm,x.cycles.all,x.all.diverted,x.declines,x.cash.net,x.cash.upgrades,x.cash.residual,x.gap)
  }
}
module.exports={tasks,inspect,group,median,report}
