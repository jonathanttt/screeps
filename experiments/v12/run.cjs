'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
function run(root=__dirname,prefix='v12',extend=s=>s){
const [variant='container',id='41019-open',count='70000',port='27858']=process.argv.slice(2)
assert(require(path.join(root,'plan.cjs')).variants.includes(variant))
require('../v9/cases.cjs').parse(id)
const dir=path.join(root,'runs',variant)
fs.mkdirSync(dir,{recursive:true})
assert(!fs.existsSync(path.join(dir,'results',id+'.json')),'result already exists')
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
s=patch(s,"kind='v9-'+id","kind='"+prefix+"-"+variant+"-'+id")
s=patch(s,' const result={seed,mode,rooms,',' const result={variant:"'+variant+'",seed,mode,rooms,')
s=patch(s,' const clock=Date.now()',` const stats12=players.map(()=>({stationBuild:0,stationRepair:0,autoStored:0,firstOnline:0,stock:0,
   drops:0,dropped:0,pickups:0,picked:0,deposits:0,deposited:0,withdrawals:0,withdrawn:0}))
 const depotIds=new Map()
 const clock=Date.now()`)
s=patch(s,'     if(ctrl.level>=2)',`     const depot=base.find(o=>o.type==='container')
     if(depot){
       const st=stats12[i]
       depotIds.set(depot._id,i)
       st.stock=depot.store.energy||0
       if(!st.firstOnline){st.firstOnline=tick;mark(i,'station')}
     }else stats12[i].stock=0
     if(ctrl.level>=2)`)
s=patch(s,'     if(event===C.EVENT_HARVEST){',`     if(event===C.EVENT_BUILD&&data.structureType==='container')stats12[i].stationBuild+=data.amount
     if(event===C.EVENT_REPAIR&&depotIds.has(data.targetId))stats12[i].stationRepair+=data.energySpent
     if(event===C.EVENT_TRANSFER&&data.resourceType==='energy'){
       if(depotIds.has(data.targetId)){
         const st=stats12[depotIds.get(data.targetId)]
         st.deposits++;st.deposited+=data.amount
       }
       if(depotIds.has(objectId)){
         const st=stats12[depotIds.get(objectId)]
         st.withdrawals++;st.withdrawn+=data.amount
       }
     }
     if(event===C.EVENT_HARVEST){`)
// The engine's _create-energy sends drops on the tile straight to the
// container. This increases stock without an EVENT_TRANSFER.
s=patch(s,'   if(key||stopped){',`   for(const st of stats12){
     const extra=st.stock+st.withdrawn-st.deposited-st.autoStored
     assert(Number.isInteger(extra)&&extra>=0,'unexpected stock loss')
     st.autoStored+=extra
   }
   if(key||stopped){
     result.logistics=await Promise.all(bots.map(async (bot,i)=>{
       const mem=JSON.parse(await env.get(env.keys.MEMORY+bot.id))
       const {drops=0,dropped=0,pickups=0,picked=0,bin}=mem.station||{}
       const snap={...stats12[i],drops,dropped,pickups,picked,flowMoves:mem.flowMoves||0,relays:mem.relays||0}
       if(result.variant==='ground'&&bin)snap.stock=all[players[i].room].find(o=>o.type==='energy'&&o.x===bin.x&&o.y===bin.y)?.energy||0
       players[i].stats.station=snap
       return snap
     }))`)
s=patch(s,'         structures,trails,holder:',`         depots:os.filter(o=>o.type==='container'||o.type==='constructionSite'&&o.structureType==='container').map(o=>[o.x,o.y,o.store?.energy||0,o.hits||0,o.type==='container'?-1:Math.floor(o.progress*100/o.progressTotal)]),
         structures,trails,holder:`)
s=patch(s,'if(tick%500===0||tick===50||stopped){',`if(tick%500===0||tick===50||tick===ticks||stopped){
     fs.writeFileSync('results/'+id+'-logistics.json',JSON.stringify({tick,logistics:result.logistics}))`)
s=patch(s,' const final=(await',` for(const s of result.logistics){
   if(result.variant==='container')assert.equal(s.deposited+s.autoStored-s.withdrawn,s.stock)
   else assert.equal(s.stationBuild,0)
 }
 const final=(await`)
// Refresh on every completed tick. A long gap between timer callbacks can
// be a suspended laptop, so count consecutive missed polls, not wall time.
s=patch(s,"const timer=setTimeout(()=>fail(Error('No progress for 180 s')),180000)",`let missed=0
const timer=setInterval(()=>{if(++missed>=19)fail(Error('No progress for 18 active polls'))},10000)`)
s=patch(s,'timer.refresh()','missed=0')
s=s.replaceAll('clearTimeout(timer)','clearInterval(timer)')
// On a laptop the process can be suspended for longer than the default
// 5 s driver watchdog. Keep all bot budgets and game constants unchanged.
if(process.env.LAB_RUNNER_GRACE!=='0'){
 s=patch(s,'const start=server.startProcess.bind(server)',`const runnerMods=path.join(work,'runner-mods.json')
 const grace=path.join(work,'grace.cjs')
 fs.writeFileSync(grace,"module.exports=config=>{if(config.engine){config.engine.mainLoopResetInterval=180000;console.log('runner watchdog 180s')}}")
 fs.writeFileSync(runnerMods,JSON.stringify({mods:[grace],bots:{}}))
 const start=server.startProcess.bind(server)`)
 s=patch(s,'MODFILE:server.opts.modfile',"MODFILE:name==='engine_runner'?runnerMods:server.opts.modfile")
}
s=extend(s,patch)
const script=path.join(dir,'bench-'+id+'.cjs')
fs.writeFileSync(script,s)
const run=spawnSync(process.execPath,['--no-node-snapshot',script,id,count,port],{stdio:'inherit'})
if(run.error)throw run.error
process.exitCode=run.status??1

}
if(require.main===module)run()
module.exports={run}
