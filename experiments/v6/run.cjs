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
        const child=spawn(process.execPath,['--no-node-snapshot','bench.cjs',id,'4400',file],{
          env:{...process.env,BENCH_PORT:String(25651+i)},stdio:'inherit',windowsHide:true
        })
        child.once('error',reject)
        child.once('exit',code=>code===0?resolve():reject(Error(id+' failed, exit code '+code)))
      })
      const {stats,milestones,firstError}=read('results/'+id)
      assert.equal(firstError,null)
      assert.equal(stats.tick,milestones.rcl3)
    }
  }
  try{await Promise.all(Array.from({length:jobs},(_,i)=>worker(i)))}
  catch(e){queue.length=0;throw e}
}
async function confirm(plans){
  const trials=plans.map(row=>({...row,id:'check-'+row.id}))
  fs.writeFileSync('results/confirm.json',JSON.stringify(trials))
  await batch(trials.map(r=>r.id),'results/confirm.json')
  for(const {id} of plans){
    const base='results/'+id,other='results/check-'+id
    assert(fs.readFileSync(base+'.csv').equals(fs.readFileSync(other+'.csv')),id+' per-tick mismatch')
    assert.deepEqual(read(base).frames,read(other).frames)
    assert.equal(read(base).hash,read(other).hash)
    console.log(id,'repeat identical',read(base).milestones.rcl3)
  }
}
async function main(){
  if(mode==='all'){
    const completed=new Set()
    for(const stage of ['base','mix','full']){
      run('plans.cjs',stage)
      const ids=read('plans').map(r=>r.id).filter(id=>!completed.has(id))
      await batch(ids)
      ids.forEach(id=>completed.add(id))
    }
  }
  const plans=read('plans')
  if(mode==='compare'){
    const ids=['m2','i1','d1','a7','c1','f1','f2','f3']
    await batch(ids)
    console.table(ids.map(id=>{
      const {milestones,checkpoints}=read('results/'+id)
      return {id,rcl3:milestones.rcl3,mined500:checkpoints[500].harvested,upgraded2000:checkpoints[2000].upgrades}
    }))
    return
  }
  run('pack.cjs')
  const tick=id=>read('results/'+id).milestones.rcl3
  const best=Math.min(...plans.map(r=>tick(r.id)))
  const checks=['m2','i1','i5','c1','c6','f1','f2','f3']
  await confirm(plans.filter(r=>tick(r.id)===best||checks.includes(r.id)))
}
main().catch(e=>{console.error(e);process.exitCode=1})
