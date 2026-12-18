'use strict'
// Every candidate runs on a new local runner and processor. Parallel workers use distinct storage ports.
const fs=require('node:fs'),assert=require('node:assert/strict')
const {execFileSync,spawn}=require('node:child_process')
process.chdir(__dirname)
const mode=process.argv[2]||'compare'
const jobs=Number(process.argv[3]||2)
assert(['compare','all','verify'].includes(mode)&&Number.isInteger(jobs)&&jobs>=1&&jobs<=8,
  'node run.cjs [compare|all|verify] [parallelism 1..8]')
const read=name=>JSON.parse(fs.readFileSync(name+'.json','utf8'))
const run=(...args)=>execFileSync(process.execPath,args,{windowsHide:true,stdio:'inherit'})
async function batch(ids,file='plans.json'){
  const queue=[...ids]
  async function worker(i){
    while(queue.length){
      const id=queue.shift()
      await new Promise((resolve,reject)=>{
        const child=spawn(process.execPath,['--no-node-snapshot','bench.cjs',id,'8000',file],{
          env:{...process.env,BENCH_PORT:String(26401+i)},stdio:'inherit',windowsHide:true
        })
        child.once('error',reject)
        child.once('exit',code=>code===0?resolve():reject(Error(id+' failed, exit code '+code)))
      })
      const {stats,milestones,firstError}=read('results/'+id)
      assert.equal(firstError,null)
      assert(milestones.rcl3,id+' did not reach RCL3')
    }
  }
  try{await Promise.all(Array.from({length:jobs},(_,i)=>worker(i)))}
  catch(e){queue.length=0;throw e}
}

async function main(){
  if(mode==='verify')return run('pack.cjs')
  if(mode==='all'){
    const done=new Set()
    for(const stage of ['base','mix','full','terrain']){
      run('plans.cjs',stage)
      const next=read('plans').filter(r=>!done.has(r.id)).map(r=>r.id)
      await batch(next)
      for(const id of next)done.add(id)
    }
    run('pack.cjs')
    return
  }
  const subset=process.argv.slice(4)
  await batch(subset.length?subset:['f1','c2','x3','h4','t1','t2','t8','t9','t5'])
}
main().catch(e=>{console.error(e);process.exitCode=1})
