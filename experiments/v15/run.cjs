'use strict'
// Launch one isolated local server per map. Each race owns its files and port.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const [variant,seed,port,smoke]=process.argv.slice(2)
const plan=require('./plan.cjs')
assert(plan.variants.includes(variant)&&plan.seeds.includes(+seed))
assert(!smoke||smoke==='--smoke')
const dir=path.join(__dirname,'runs',(smoke?'smoke-':'')+variant+'-'+seed)
fs.mkdirSync(dir,{recursive:true})
assert(!fs.existsSync(path.join(dir,'results',seed+'-open.json'))||smoke,'Completed run already exists')
const grace=path.join(dir,'grace.cjs')
fs.writeFileSync(grace,"module.exports=config=>{if(config.engine)config.engine.mainLoopResetInterval=180000}")
fs.writeFileSync(path.join(dir,'mods.json'),JSON.stringify({mods:[grace],bots:{}}))
const job=require('node:child_process').spawnSync(process.execPath,['--no-node-snapshot',path.join(__dirname,'bench.cjs'),variant,seed+'-open',smoke?'200':'70000',port],{cwd:dir,stdio:'inherit',windowsHide:true})
if(job.error)throw job.error
process.exitCode=job.status??1
