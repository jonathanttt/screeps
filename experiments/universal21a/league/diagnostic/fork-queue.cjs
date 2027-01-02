'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process'),{base,jobs}=require('./fork-collect.cjs')
const pause=ms=>new Promise(ok=>setTimeout(ok,ms))
async function queue(tasks,width,offset=0){
  assert(Number.isInteger(offset)&&offset>=0&&offset+width<=4)
  assert(Number.isInteger(width)&&width>0&&width<=4)
  os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
  const flag=path.join(base,'enabled')
  assert(fs.existsSync(flag))
  async function lane(l){
    await pause(l*5500)
    while(tasks.length&&fs.existsSync(flag)){
      if(os.freemem()<1.35*1024**3){await pause(12000);continue}
      const {script,key,args,done}=tasks.shift()
      if(fs.existsSync(done))continue
      const log=fs.openSync(path.join(base,key+'.log'),'a')
      console.log('started',key)
      const child=spawn(process.execPath,['--no-node-snapshot',path.join(__dirname,script),...args,39730+l+offset],
        {stdio:['ignore',log,log],windowsHide:true})
      fs.closeSync(log)
      const status=await new Promise((res,rej)=>{child.on('exit',res);child.on('error',rej)})
      assert.equal(status,0,key)
      assert(fs.existsSync(done),key)
      console.log('completed',key)
    }
  }
  await Promise.all(Array.from({length:width},(_,i)=>lane(i)))
}
if(require.main===module){
  const tasks=process.argv[2]==='collect'?jobs.map((j,i)=>({script:'fork-collect.cjs',args:[i],key:'source'+i,done:path.join(base,'source'+i,'done.json')})).filter(r=>!fs.existsSync(r.done)):require('./fork-plan.cjs').tasks()
  queue(tasks,+process.argv[3]).catch(e=>{console.error(e);process.exitCode=1})
}
module.exports={queue}
