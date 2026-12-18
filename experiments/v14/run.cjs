'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const [variant='v14',id='41019-open',count='70000',port='27878']=process.argv.slice(2)
assert(require('./plan.cjs').variants.includes(variant))
require('../v9/cases.cjs').parse(id)
const dir=path.join(__dirname,'runs',variant)
fs.mkdirSync(path.join(dir,'results/preview'),{recursive:true})
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8').replaceAll('\r\n','\n')
function patch(s,from,to){
  assert.equal(s.split(from).length,2,'V9 source drift: '+from)
  return s.replace(from,()=>to)
}
let s=read('../v9/bench.cjs')
s=require('./blind-observer.cjs')(s,patch,variant,id,count)
s=patch(s,"require('./cases.cjs')","require('../../../v9/cases.cjs')")
s=patch(s,"require('./grid.cjs')","require('../../plan.cjs')")
s=patch(s,'prepare(seed,mode)',"prepare(seed,mode,'"+variant+"')")
s=patch(s,"kind='v9-'+id","kind='v14-"+variant+"-'+id")
s=patch(s,'if(tick%500===0||tick===50||stopped){',`if(tick%500===0||tick===50||tick===ticks||stopped){
     result.logistics=await Promise.all(bots.map(async bot=>{
       const {flowMoves=0,relays=0,relayEnergy=0,dockLoads=0,scaledSpawns=0,extCharged=0,starvation,roi,station14,fleet14}=JSON.parse(await env.get(env.keys.MEMORY+bot.id))
       return {flowMoves,relays,relayEnergy,dockLoads,scaledSpawns,extCharged,starvation,roi,station14,fleet14}
     }))
     ;(result.samples??=[]).push({tick,logistics:result.logistics})
     fs.writeFileSync('results/'+id+'-logistics.json',JSON.stringify({tick,logistics:result.logistics}))`)
s=patch(s,"const timer=setTimeout(()=>fail(Error('No progress for 180 s')),180000)",`let missed=0
const timer=setInterval(()=>{if(++missed>=19)fail(Error('No progress for 18 active polls'))},10000)`)
s=patch(s,'timer.refresh()','missed=0')
s=s.replaceAll('clearTimeout(timer)','clearInterval(timer)')
s=patch(s,' const result={seed,mode,rooms,',' const result={variant:"'+variant+'",seed,mode,rooms,')
const grace=path.join(dir,'grace.cjs')
fs.writeFileSync(grace,"module.exports=config=>{if(config.engine){config.engine.mainLoopResetInterval=180000}}")
const runnerMods=path.join(dir,'runner-mods-'+id+'.json')
fs.writeFileSync(runnerMods,JSON.stringify({mods:[grace],bots:{}}))
s=patch(s,'MODFILE:server.opts.modfile',"MODFILE:name==='engine_runner'?"+JSON.stringify(runnerMods)+":server.opts.modfile")
const script=path.join(dir,'bench-'+id+'.cjs')
fs.writeFileSync(script,s)
const run=spawnSync(process.execPath,['--no-node-snapshot',script,id,count,port],{stdio:'inherit'})
if(run.error)throw run.error
process.exitCode=run.status??1
