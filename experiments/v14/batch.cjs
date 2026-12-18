'use strict'
// Fail closed on an invalid or changed draw. Completed, verified races may be reused
// after an interruption. A failed worker never substitutes a different seed.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const {blind,spec,logfile,replay,validate}=require('./blind-verify.cjs')
const test=process.argv.includes('--blind')
const config=test?blind:spec
const variant=test?blind?.variants[0]:(process.argv.includes('--backlog')?'v14b':'v14')
assert(config,'Use node draw.cjs after finishing training')
const jobs=Number(process.argv[2]||2),firstPort=Number(process.argv[3]||31700)
assert(Number.isInteger(jobs)&&jobs>=1&&jobs<=10)
assert(Number.isInteger(firstPort)&&firstPort>1024&&firstPort+config.seeds.length<65535)
const logDir=path.join(__dirname,'runs','logs')
fs.mkdirSync(logDir,{recursive:true})
let index=0
async function worker(){
  while(index<config.seeds.length){
    const i=index++,seed=config.seeds[i]
    const output=logfile(seed,variant)
    if(!fs.existsSync(output)){
      const file=path.join(logDir,variant+'-'+seed+'.log')
      const fd=fs.openSync(file,'a')
      fs.writeSync(fd,new Date().toISOString()+'\n')
      const args=[path.join(__dirname,'run.cjs'),variant,seed+'-open',String(config.limit),String(firstPort+i)]
      if(test)args.push('--blind')
      console.log('Running',seed,'port',firstPort+i)
      const run=spawn(process.execPath,args,{cwd:__dirname,stdio:['ignore',fd,fd],windowsHide:true})
      fs.closeSync(fd)
      const status=await new Promise((resolve,reject)=>run.once('error',reject).once('exit',resolve))
      if(status!==0){console.error('Failed',seed,'see',file);process.exitCode=1; continue}
    }
    const meta=validate(replay(JSON.parse(fs.readFileSync(output))),seed,variant)
    console.log('Verified',seed,meta.end,meta.summary.map(s=>s.rcl5))
  }
}
Promise.all(Array.from({length:jobs},worker)).catch(e=>{console.error(e);process.exitCode=1})
