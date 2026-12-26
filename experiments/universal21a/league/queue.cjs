'use strict'
// Fill idle slots without launching one pool per experiment.
// For a clean run use node league/queue.cjs 4. The last long game may
// already be reserved by a previous v22/arena.cjs process.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const os=require('node:os')
const {spawn,execFileSync}=require('node:child_process')
const {progress}=require('../v22/progress.cjs')
const protocol=require('../v22/protocol.json')
const {directory,logdir}=require('./arena.cjs')
const longDir=path.resolve(__dirname,'../v22')
const label=row=>[row.variant,row.seed,row.rotation,protocol.ticks].join('-')
const delay=ms=>new Promise(r=>setTimeout(r,ms))
function tasks(reserved){
  const work=[]
  for(const row of progress().rows){
    const {seed,rotation,variant}=row
    const ref=protocol.maps.find(x=>x.seed===seed)
    const digest=ref.programs[variant][ref.starts.findIndex(a=>a[0]==='V21.A')]
    const id=label(row)
    const dest=path.join(longDir,'results',id+'.json.gz')
    work.push({id,dest,log:path.join(longDir,'scratch',id+'.log'),reserved:reserved.has(id),
      program:path.join(longDir,'engine.cjs'),args:port=>[rotation,protocol.ticks,port,seed,variant,digest]})
  }
  for(const name of ['train-A-B-O','train-C-O','train-D-O']){
    for(const job of require('./'+name+'.lock.json')){
      const {id,seed,rotation,leg,a,b,ticks,normalized}=job
      work.push({id,dest:path.join(directory,id+'.json.gz'),log:path.join(logdir,id+'.log'),
        program:path.join(__dirname,'engine/run.cjs'),args:port=>[seed,rotation,leg,a,b,ticks,port],
        env:{LEAGUE_LOCK:JSON.stringify(normalized)}})
    }
  }
  // Interleave training with the longer comparisons; results never affect the order.
  const long=work.slice(0,30),short=work.slice(30),mixed=[]
  while(long.length||short.length)mixed.push(...long.splice(0,3),...short.splice(0,2))
  return mixed
}
async function play(job,port){
  const {log,id,program,dest}=job
  fs.mkdirSync(path.dirname(log),{recursive:true})
  fs.mkdirSync(path.dirname(dest),{recursive:true})
  if(fs.existsSync(log)){
    const stamp='.incomplete-'+Date.now()
    for(const ext of ['.log','.frames','.partial.json.gz']){
      const previous=log.slice(0,-4)+ext
      if(fs.existsSync(previous))fs.renameSync(previous,previous+stamp)
    }
  }
  const fd=fs.openSync(log,'a')
  const p=spawn(process.execPath,['--no-node-snapshot',program,...job.args(port)],{
    windowsHide:true,stdio:['ignore',fd,fd],env:{...process.env,...job.env}})
  fs.closeSync(fd)
  console.log(new Date().toISOString(),'start',id,port,p.pid)
  const code=await new Promise((resolve,reject)=>{p.on('error',reject);p.on('exit',resolve)})
  assert(code===0&&fs.existsSync(dest),'no final replay for '+id)
  console.log(new Date().toISOString(),'finish',id)
}
async function main(){
  os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
  const limit=Number(process.argv[2]||4)
  assert(Number.isInteger(limit)&&limit>0&&limit<=10)
  const jobs=tasks(new Set(process.argv.slice(3)))
  const active=new Set(),failed=new Set()
  let last=''
  while(true){
    const open=jobs.filter(j=>!fs.existsSync(j.dest))
    if(!open.length&&!active.size)break
    const locked=j=>fs.existsSync(j.dest+'.lock')
    const used=active.size+open.filter(j=>!j.owned&&locked(j)).length
    const stage=[jobs.length-open.length,used,failed.size].join('/')
    if(last!==stage)console.log(new Date().toISOString(),'finished/running/failed',stage)
    last=stage
    const next=open.find(j=>!j.reserved&&!j.owned&&!locked(j))
    if(used<limit&&next&&os.freemem()>1.35*1024**3){
      let port=39900
      while(active.has(port))port++
      active.add(port)
      next.owned=true
      play(next,port).catch(err=>{failed.add(next.id);console.error(err)}).finally(()=>active.delete(port))
      await delay(5000)
    }else if(!used&&!next)throw Error('incomplete '+open.map(j=>j.id).join(','))
    else await delay(30000)
  }
  const command=(...args)=>execFileSync(process.execPath,args,{stdio:'inherit',windowsHide:true,cwd:path.dirname(__dirname)})
  const scratch=path.join(longDir,'scratch','qualify')
  command('v22/publish.cjs',scratch,'--final')
  command('v22/compare.cjs',path.join(scratch,'v22'),'--final')
  command('league/select.cjs',String(Math.min(6,limit)),'39830')
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1})
module.exports={tasks}
