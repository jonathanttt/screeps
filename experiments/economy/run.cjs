'use strict'
// Independent ports, database paths and result files. This queue does not
// split a simulation tick or change the order of the two players' actions.
const {spawn}=require('node:child_process')
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {policies,prepare}=require('./plan.cjs')
const {build}=require('./runner.cjs')
async function main(){
  const [seedArg='11989',jobsArg='1',portArg='28601']=process.argv.slice(2)
  const seed=Number(seedArg),jobs=Number(jobsArg),port=Number(portArg)
  assert(Number.isSafeInteger(seed)&&seed>0)
  assert(Number.isInteger(jobs)&&jobs>=1&&jobs<=policies.length)
  if(process.env.CODEX_LOCAL_WORKERS)assert.equal(jobs,1,'Run one multi-process simulation at a time in the shared local pool')
  assert(Number.isInteger(port)&&port>=1024&&port+jobs<=65536)
  build()
  const ids=policies.map(m=>seed+'-'+m)
  const queue=[]
  for(const id of ids){
    const dir=path.join(__dirname,'runs',id)
    const output=path.join(dir,'results',id+'.json')
    const mode=id.split('-')[1]
    const planned=prepare(seed,mode)
    if(fs.existsSync(output)){
      const record=JSON.parse(fs.readFileSync(output,'utf8'))
      require('./report.cjs').validate(record,planned)
      console.log('Verified cached',id)
    }else queue.push(id)
  }
  const errors=[]
  async function worker(i){
    while(queue.length){
      const id=queue.shift()
      const logfile=fs.openSync(path.join(__dirname,id+'.log'),'a')
      try{
        console.log('Starting',id,'on',port+i)
        const code=await new Promise((resolve,reject)=>{
          const child=spawn(process.execPath,[path.join(__dirname,'runner.cjs'),id,String(port+i),'70000'],
            {windowsHide:true,stdio:['ignore',logfile,logfile]})
          child.once('error',reject)
          child.once('exit',resolve)
        })
        if(code!==0)errors.push(id)
      }finally{fs.closeSync(logfile)}
    }
  }
  await Promise.all(Array.from({length:jobs},(_,i)=>worker(i)))
  if(errors.length)throw Error('See logs for '+errors.join(', '))
  require('./report.cjs').report(seed)
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1})
