'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {file}=require('./convert-run.cjs'),{patch}=require('./convert-build.cjs')
const {summarize}=require('./convert-report.cjs'),{hash}=require('../four/map.cjs')
function job(arm,index=7){
  assert(['Gate','Bend','Space','Clear','ClearLong'].includes(arm))
  assert(index===7||index===5&&arm==='ClearLong')
  return {script:'convert-run.cjs',key:'Convert-'+index+'-8000-'+arm,args:[index,8000,arm],done:file(index,8000,arm)}
}
function report(){
  const {r,job}=require('./pursuit.cjs').build(7,'Long')
  const specs=require('./convert-plan.cjs').plan(8000).filter(j=>j.index===7)
  const horizon=500
  const rows=['Base','Return','Gate','Bend','Space','Clear'].map(arm=>{
    const raw=JSON.parse(fs.readFileSync(file(7,8000,arm)))
    const spec=specs.find(j=>j.arm===arm)||{...specs[0],arm,horizon,code:hash(patch(r.modules[job.seat],arm))}
    summarize(raw,spec)
    const {stats,traffic}=raw.frames[horizon/50]
    const row={arm,code:spec.code,initial:raw.initial,stats:stats[raw.seat],traffic}
    if(raw.edge)row.edge=raw.edge
    if(raw.gate){
      assert.equal(raw.edge.observed,traffic.bounces)
      assert.equal(raw.gate.inside.step||0,traffic.moves)
      Object.assign(row,{flags:raw.gate,edge:raw.edge})
    }
    return row
  })
  assert(rows.every(x=>x.initial===rows[0].initial))
  assert(rows[2].flags)
  const room=r.world.rooms.indexOf(job.home)
  const [x,y]=rows[2].edge.tiles[0][0].split(',').map(Number)
  assert.equal(x,0)
  const patchMap=Array.from({length:7},(_,dy)=>r.world.terrain[room].slice(50*(y+dy-3),50*(y+dy-3)+7))
  const output={seed:job.seed,home:job.home,slot:8000,horizon,digest:specs[0].digest,rows,entry:[x,y],patchMap}
  fs.writeFileSync(path.join(__dirname,'gate-results.json'),JSON.stringify(output)+'\n')
  return output
}
function extended(){
  const groups=require('./convert-report.cjs').aggregate(8000,false)
  const output=groups.map(g=>{
    const {r,job}=require('./pursuit.cjs').build(g.index,'Long')
    const p=require('./convert-plan.cjs').plan(8000).find(j=>j.index===g.index)
    const arm='ClearLong'
    const code=hash(patch(r.modules[job.seat],arm))
    assert.equal(code,hash(patch(r.modules[job.seat],'Clear')))
    const raw=JSON.parse(fs.readFileSync(file(g.index,8000,arm)))
    const clear=summarize(raw,{...p,code,arm})
    const controls=g.rows.filter(t=>['Base','Repeat'].includes(t.arm))
    assert.equal(controls.length,2)
    assert(controls.every(c=>c.initial===clear.initial))
    const change={}
    for(const k of ['upgrades','net','delivered','lost','rival']){
      const [a,b]=controls.map(c=>c.stats[k])
      change[k]={vsMean:clear.stats[k]-(a+b)/2,spread:Math.abs(a-b)}
    }
    return {seed:g.seed,index:g.index,home:g.home,slot:8000,digest:g.digest,controls,clear,edge:raw.edge,change}
  })
  fs.writeFileSync(path.join(__dirname,'gate-long.json'),JSON.stringify(output)+'\n')
  return output
}
if(require.main===module){
  const arm=process.argv[2]
  if(arm==='report-long'){
    for(const g of extended())console.log(g.home,g.clear.traffic,g.change)
  }else if(arm)require('./fork-queue.cjs').queue(arm==='ClearLong'?[job(arm),job(arm,5)]:[job(arm)],1,0).catch(e=>{console.error(e);process.exitCode=1})
  else for(const x of report().rows)console.log(x.arm,x.stats.upgrades,x.stats.net,x.stats.delivered,x.traffic.bounces,x.traffic.moves,JSON.stringify(x.flags),JSON.stringify(x.edge))
}
module.exports={report,job,extended}
