'use strict'
// Isolate the bottleneck intervention. Use the same observer, but no supply shock.
// The file executed in runs/ is generated from tracked source with exact anchors.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const [variant,port,smoke]=process.argv.slice(2),seed=906579
assert(['v14b','cap'].includes(variant)&&+port>1024)
assert(!smoke||smoke==='--smoke')
const dir=path.join(__dirname,'runs',(smoke?'smoke-':'')+'stress-'+variant)
fs.mkdirSync(dir,{recursive:true})
assert(!fs.existsSync(path.join(dir,'results',seed+'-open.json'))||smoke,'Output already exists')
const grace=path.join(dir,'grace.cjs')
fs.writeFileSync(grace,"module.exports=config=>{if(config.engine)config.engine.mainLoopResetInterval=180000}")
fs.writeFileSync(path.join(dir,'mods.json'),JSON.stringify({mods:[grace],bots:{}}))
let src=fs.readFileSync(path.join(__dirname,'bench.cjs'),'utf8').replaceAll('\r\n','\n')
function patch(a,b){assert.equal(src.split(a).length,2,a);src=src.replace(a,()=>b)}
patch("require('./outage.cjs')","require('../../outage.cjs')")
patch("require('../v9/cases.cjs')","require('../../../v9/cases.cjs')")
patch("kind='v15-'","kind='pressure-'")
patch("const {world,players:plans,modules}=require('./plan.cjs')","const {world,players:plans,modules,stress}=require('../../stress/plan.cjs')")
patch('const outage=config(ticks!==70000)','const outage={start:ticks+1,end:ticks+1}')
patch('seed,mode,variant,outage,cuts','seed,mode,variant,stress,cuts')
patch('const {budget15,evac15,alert15,starvation,roi}','const {fleet14={},starvation,roi}')
patch('return {budget15,evac15,alert15,starvation,roi}','return {fleet14,starvation,roi}')
patch('if(tick%500===0||tick===50||stopped||','if(tick%100===0||tick===50||stopped||')
patch('console.log(id,tick','if(tick%500===0||tick===50)console.log(id,tick')
const f=path.join(dir,'bench.cjs')
fs.writeFileSync(f,src)
const job=require('node:child_process').spawnSync(process.execPath,['--no-node-snapshot',f,variant,seed+'-open',smoke?'200':'40000',port],{cwd:dir,stdio:'inherit',windowsHide:true})
if(job.error)throw job.error
process.exitCode=job.status??1
