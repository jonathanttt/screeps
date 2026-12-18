'use strict'
// Every candidate runs on a new local runner and processor. Parallel workers use distinct storage ports.
const fs=require('node:fs'),assert=require('node:assert/strict')
const {execFileSync,spawn}=require('node:child_process')
process.chdir(__dirname)
const mode=process.argv[2]||'compare'
const jobs=Number(process.argv[3]||2)
assert(['compare','all','verify','long','original','long-report'].includes(mode)&&Number.isInteger(jobs)&&jobs>=1&&jobs<=8,
  'node run.cjs [compare|all|verify|long|original|long-report] [parallelism 1..8]')
const read=name=>JSON.parse(fs.readFileSync(name+'.json','utf8'))
const run=(...args)=>execFileSync(process.execPath,args,{windowsHide:true,stdio:'inherit'})
async function batch(ids,file='plans.json'){
  const original=mode==='original',long=mode==='long'||original
  const queue=[...ids]
  async function worker(i){
    while(queue.length){
      const id=queue.shift()
      await new Promise((resolve,reject)=>{
        const child=spawn(process.execPath,['--no-node-snapshot','bench.cjs',id,long?'80000':'4800',file,original?'original':long?'5':'3'],{
          env:{...process.env,BENCH_PORT:String(Number(process.env.FIRST_PORT||26601)+i)},stdio:'inherit',windowsHide:true
        })
        child.once('error',reject)
        child.once('exit',code=>code===0?resolve():reject(Error(id+' failed, exit code '+code)))
      })
      if(long){assert(read('results/'+id+(original?'-long':'-rcl5')).samples.length);continue}
      const {stats,milestones,firstError}=read('results/'+id)
      assert.equal(firstError,null)
      assert(milestones.rcl3||stats.tick===4800,id+' stopped early')
    }
  }
  try{await Promise.all(Array.from({length:jobs},(_,i)=>worker(i)))}
  catch(e){queue.length=0;throw e}
}

async function main(){
  if(mode==='verify')return run('pack.cjs')
  if(mode==='all'){
    const done=new Set()
    for(const stage of ['base','refine','final']){
      run('plans.cjs',stage)
      const next=read('plans').filter(r=>!done.has(r.id)).map(r=>r.id)
      await batch(next)
      for(const id of next)done.add(id)
    }
    run('pack.cjs')
    return
  }
  const subset=process.argv.slice(4)
  if(mode==='long-report')return run('pack-long.cjs')
  if(mode==='long'||mode==='original')return batch(subset.length?subset:mode==='long'?['a12','a21','a31','a32','f31']:['a12','a21','a31','a32'])
  await batch(subset.length?subset:['s11','s21','s31','a11','a21','a31'])
}
main().catch(e=>{console.error(e);process.exitCode=1})
