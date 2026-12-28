'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const assert=require('node:assert/strict'),{spawn}=require('node:child_process')
const {schedule}=require('./run.cjs')
const root=__dirname
const {read}=require('../engine/score.cjs')
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const results=path.join(root,'results'),scratch=path.join(root,'scratch')
async function play(group,job,index,port,attempt=0){
  const logfile=path.join(scratch,job.id+'.log')
  const filename=path.join(results,job.id+'.json.gz')
  if(!fs.existsSync(filename)){
    assert(!fs.existsSync(filename+'.lock'),'an engine already owns '+job.id)
    const suffix='.unfinished-'+Date.now()
    for(const ext of ['.log','.frames','.partial.json.gz']){
      const old=path.join(scratch,job.id+ext)
      if(fs.existsSync(old))fs.renameSync(old,old+suffix)
    }
    const fd=fs.openSync(logfile,'a')
    const p=spawn(process.execPath,['--no-node-snapshot','run.cjs',group,index,port],{
      cwd:root,windowsHide:true,stdio:['ignore',fd,fd]})
    fs.closeSync(fd)
    console.log(new Date().toISOString(),'start',job.id,port,p.pid)
    const code=await new Promise((r,e)=>{p.on('exit',r);p.on('error',e)})
    if(require('../engine/resume.cjs').again(code,attempt,filename)){
      await delay(3000)
      return play(group,job,index,port,attempt+1)
    }
    assert.equal(code,0,job.id+' failed')
  }
  const d=read(filename)
  assert(d.complete&&d.recorded===job.ticks&&d.seed===job.seed&&d.rotation===job.rotation)
  assert.equal(d.engine,'4.4.3')
  assert.deepEqual(d.league.normalized,job.normalized)
  assert.deepEqual(d.league.roles,job.roles)
  assert.equal(d.pairs.length,6)
  assert(d.players.every(p=>p.stats.harvest>0))
  console.log(new Date().toISOString(),'verified',job.id)
}
async function block(group,n,base,share=false){
  const todo=schedule(group).map((job,index)=>({job,index}))
  async function worker(k){
    await delay(k*5500)
    while(todo.length){
      // Three slots belong to the parallel long-run queue until its verdict.
      if(share&&k>0&&!fs.existsSync(path.join(root,'../verdict.json'))){
        await delay(30000+k*1800);continue
      }
      if(os.freemem()<1.35*1024**3){await delay(20000);continue}
      const next=todo.shift()
      await play(group,next.job,next.index,base+k)
    }
  }
  await Promise.all(Array.from({length:n},(_,i)=>worker(i)))
}
async function main(){
  os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
  const [mode,count='1',port='39700']=process.argv.slice(2)
  const n=+count,base=+port
  assert(Number.isInteger(n)&&n>0&&n<=4&&Number.isInteger(base)&&base>=39000&&base+n<=41000)
  fs.mkdirSync(results,{recursive:true});fs.mkdirSync(scratch,{recursive:true})
  if(mode==='alongside'){
    require('./rank.cjs').save('pilot')
    for(const group of ['challenge','defend']){
      await block(group,n,base,true)
      require('./rank.cjs').save(group)
    }
    require('./champion.cjs').save()
  }else if(mode==='after'){
    // An interrupted original queue must not silently start a second pool.
    const mark=path.join(root,'../verdict.json')
    while(!fs.existsSync(mark)){
      await delay(60000)
      if(!fs.existsSync(mark)&&!require('../queue.cjs').tasks(new Set()).some(j=>fs.existsSync(j.dest+'.lock'))){
        const busy=fs.readdirSync(path.join(root,'../engine/results')).some(f=>f.endsWith('.lock'))
        if(!busy)await delay(60000)
      }
    }
    assert.equal(JSON.parse(fs.readFileSync(mark)).rounds.length,2)
    assert(fs.existsSync(path.join(root,'pilot.json')))
    for(const group of ['challenge','defend']){
      await block(group,n,base)
      require('./rank.cjs').save(group)
    }
    require('./champion.cjs').save()
  }else if(mode==='all'){
    for(const group of ['smoke','pilot','challenge','defend']){
      await block(group,n,base)
      if(group!=='smoke')require('./rank.cjs').save(group)
    }
    require('./champion.cjs').save()
  }else if(mode==='share'||mode==='early'){
    // Reserve one pending V22 slot in a running four-slot queue. Release it
    // after the pilot. Files for completed or running games are never changed.
    assert.equal(n,1)
    const tasks=require('../queue.cjs').tasks(new Set())
    const spare=tasks.find(j=>j.id==='O-280200042-0-70000')
    const flag=spare.dest+'.lock',pid=String(process.pid)
    assert(!fs.existsSync(spare.dest))
    fs.writeFileSync(flag,pid,{flag:'wx'})
    const release=()=>{if(fs.existsSync(flag)&&fs.readFileSync(flag,'utf8')===pid)fs.unlinkSync(flag)}
    process.on('exit',release)
    try{
      while(tasks.filter(j=>j!==spare&&fs.existsSync(j.dest+'.lock')).length>=4)await delay(8000)
      if(mode==='early'){
        const jobs=schedule('challenge')
        for(const [i,j] of jobs.slice(0,4).entries()){
          while(os.freemem()<1.35*1024**3)await delay(20000)
          await play('challenge',j,i,base)
        }
      }else{
        await block('smoke',1,base)
        await block('pilot',1,base)
        require('./rank.cjs').save('pilot')
      }
    }finally{release()}
  }else{
    await block(mode,n,base)
    if(mode!=='smoke')require('./rank.cjs').save(mode)
  }
}
if(require.main===module)main().catch(err=>{console.error(err);process.exitCode=1})
module.exports={block}
