'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const [variant='v11',id='41019-open',count='70000',port='27858']=process.argv.slice(2)
assert(require('./plan.cjs').variants.includes(variant))
require('../v9/cases.cjs').parse(id)
const dir=path.join(__dirname,'runs',variant)
fs.mkdirSync(dir,{recursive:true})
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8').replaceAll('\r\n','\n')
function patch(s,from,to){
  assert.equal(s.split(from).length,2,'V9 source drift: '+from)
  return s.replace(from,()=>to)
}
// Keep V9 files, results, assertions and both players' modules isolated.
let s=read('../v9/bench.cjs')
s=patch(s,"require('./cases.cjs')","require('../../../v9/cases.cjs')")
s=patch(s,"require('./grid.cjs')","require('../../plan.cjs')")
s=patch(s,'prepare(seed,mode)',"prepare(seed,mode,'"+variant+"')")
s=patch(s,"kind='v9-'+id","kind='v11-"+variant+"-'+id")
s=patch(s,'if(tick%500===0||tick===50||stopped){',`if(tick%500===0||tick===50||tick===ticks||stopped){
     result.logistics=await Promise.all(bots.map(async bot=>{
       const {flowMoves=0,relays=0,relayEnergy=0,gateRelays=0,gateTimeouts=0,dockLoads=0,drops=0,dropped=0}=JSON.parse(await env.get(env.keys.MEMORY+bot.id))
       return {flowMoves,relays,relayEnergy,gateRelays,gateTimeouts,dockLoads,drops,dropped}
     }))
     fs.writeFileSync('results/'+id+'-logistics.json',JSON.stringify({tick,logistics:result.logistics}))`)
// Refresh on every completed tick. A long gap between timer callbacks can
// be a suspended laptop, so count consecutive missed polls, not wall time.
s=patch(s,"const timer=setTimeout(()=>fail(Error('No progress for 180 s')),180000)",`let missed=0
const timer=setInterval(()=>{if(++missed>=19)fail(Error('No progress for 18 active polls'))},10000)`)
s=patch(s,'timer.refresh()','missed=0')
s=s.replaceAll('clearTimeout(timer)','clearInterval(timer)')
s=patch(s,' const result={seed,mode,rooms,',' const result={variant:"'+variant+'",seed,mode,rooms,')
s=patch(s,' const result={variant:',` const gates=plans.map(p=>require('../../plan.cjs').stations(p).map(h=>h.gate))
 const result={variant:`)
s=patch(s,'     if(j!==p.room){',`     if(j===p.room&&/^rc/.test(c.name)&&prev?.room===j&&gates[i].some(h=>Math.max(Math.abs(c.x-h.x),Math.abs(c.y-h.y))<=3)){
       s.gateVisits=(s.gateVisits||0)+1
       if(a===b)s.gateIdle=(s.gateIdle||0)+1
     }
     if(j!==p.room){`)
// On a laptop the process can be suspended for longer than the default
// 5 s driver watchdog. Keep all bot budgets and game constants unchanged.
if(process.env.LAB_RUNNER_GRACE==='1'){
 s=patch(s,'const start=server.startProcess.bind(server)',`const runnerMods=path.join(work,'runner-mods.json')
 const grace=path.join(work,'grace.cjs')
 fs.writeFileSync(grace,"module.exports=config=>{if(config.engine){config.engine.mainLoopResetInterval=180000;console.log('runner watchdog 180s')}}")
 fs.writeFileSync(runnerMods,JSON.stringify({mods:[grace],bots:{}}))
 const start=server.startProcess.bind(server)`)
 s=patch(s,'MODFILE:server.opts.modfile',"MODFILE:name==='engine_runner'?runnerMods:server.opts.modfile")
}
const script=path.join(dir,'bench-'+id+'.cjs')
fs.writeFileSync(script,s)
const run=spawnSync(process.execPath,['--no-node-snapshot',script,id,count,port],{stdio:'inherit'})
if(run.error)throw run.error
process.exitCode=run.status??1
