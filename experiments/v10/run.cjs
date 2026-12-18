'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const [variant='both',id='41019-open',count='70000',port='27858']=process.argv.slice(2)
assert(['base','flow','hub','both'].includes(variant))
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
s=patch(s,"kind='v9-'+id","kind='v10-"+variant+"-'+id")
s=patch(s,'if(tick%500===0||tick===50||stopped){',`if(tick%500===0||tick===50||tick===ticks||stopped){
     result.logistics=await Promise.all(bots.map(async bot=>{
       const {flowMoves=0,relays=0,relayEnergy=0}=JSON.parse(await env.get(env.keys.MEMORY+bot.id))
       return {flowMoves,relays,relayEnergy}
     }))
     fs.writeFileSync('results/'+id+'-logistics.json',JSON.stringify({tick,logistics:result.logistics}))`)
// Refresh on every completed tick. A long gap between timer callbacks can
// be a suspended laptop, so count consecutive missed polls, not wall time.
s=patch(s,"const timer=setTimeout(()=>fail(Error('No progress for 180 s')),180000)",`let missed=0
const timer=setInterval(()=>{if(++missed>=19)fail(Error('No progress for 18 active polls'))},10000)`)
s=patch(s,'timer.refresh()','missed=0')
s=s.replaceAll('clearTimeout(timer)','clearInterval(timer)')
const script=path.join(dir,'bench.cjs')
fs.writeFileSync(script,s)
const run=spawnSync(process.execPath,['--no-node-snapshot',script,id,count,port],{stdio:'inherit'})
if(run.error)throw run.error
process.exitCode=run.status??1
