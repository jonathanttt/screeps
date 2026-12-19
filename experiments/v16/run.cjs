'use strict'
// Launch one isolated local server per map. Each race owns its files and port.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const [variant,seed,port,mode='blind']=process.argv.slice(2)
const plan=require('./plan.cjs')
assert(plan.variants.includes(variant)&&Number.isSafeInteger(+seed)&&+seed>0&&Number.isInteger(+port)&&+port>1024&&+port<65536)
assert(['blind','short','smoke'].includes(mode))
if(mode==='blind')require('./draw.cjs').checkRace(+seed,variant)
if(mode==='short')assert.equal(+seed,906579)
const dir=path.join(__dirname,'runs',(mode==='blind'?'':mode+'-')+variant+'-'+seed)
fs.mkdirSync(path.dirname(dir),{recursive:true})
fs.mkdirSync(dir)
assert(!fs.existsSync(path.join(dir,'results',seed+'-open.json')) ,'Completed run already exists')
const grace=path.join(dir,'grace.cjs')
fs.writeFileSync(grace,"module.exports=config=>{if(config.engine)config.engine.mainLoopResetInterval=180000}")
fs.writeFileSync(path.join(dir,'mods.json'),JSON.stringify({mods:[grace],bots:{}}))
const job=require('node:child_process').spawnSync(process.execPath,['--no-node-snapshot',path.join(__dirname,'bench.cjs'),variant,seed+'-open',mode==='smoke'?'200':mode==='short'?'18000':'30000',port],{cwd:dir,stdio:'inherit',windowsHide:true})
if(job.error)throw job.error
process.exitCode=job.status??1
