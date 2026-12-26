'use strict'
const path=require('node:path'),fs=require('node:fs'),{spawnSync}=require('node:child_process')
const {modes,scenarios}=require('./plan.cjs')
process.chdir(__dirname)
fs.mkdirSync('../scratch',{recursive:true})
const jobs=Object.keys(modes).flatMap(m=>scenarios.map(s=>[m,s]))
if(process.argv.includes('--reverse'))jobs.reverse()
for(const [mode,scenario] of jobs){
 const key=scenario+'-'+mode
 if(fs.existsSync('data/'+key+'.json'))continue
 const lock='../scratch/'+key+'.lock'
 try{fs.closeSync(fs.openSync(lock,'wx'))}catch(e){if(e.code==='EEXIST')continue;throw e}
 console.log(new Date().toISOString(),key)
 const job=spawnSync(process.execPath,['--no-node-snapshot','bench.cjs',mode,scenario,process.argv[2]||40811],{windowsHide:true,encoding:'utf8'})
 fs.writeFileSync('../scratch/'+key+'.log',job.stdout+job.stderr)
 fs.unlinkSync(lock)
 if(job.status!==0){console.error(job.stderr);process.exit(1)}
 console.log(job.stdout.trim().split('\n').at(-1))
}
