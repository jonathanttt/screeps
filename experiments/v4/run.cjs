'use strict'
// Run a fresh search and verify the shortlist on independent local servers.
const {execFileSync,spawn}=require('node:child_process')
const fs=require('node:fs'),assert=require('node:assert/strict')
process.chdir(__dirname)
const mode=process.argv[2]||'top5'
const jobs=Number(process.argv[3]||2)
assert(['top5','all'].includes(mode)&&Number.isInteger(jobs)&&jobs>0&&jobs<=8,'node run.cjs [top5|all] [1..8]')
const run=file=>execFileSync(process.execPath,[file+'.cjs'],{stdio:'inherit',windowsHide:true})
const queue=[],results=[]
for(const name of mode==='all'?['search','finals','sprint','express','dash']:['search']){
  run(name)
  const file=name==='search'?'plans.json':name+'.json'
  for(const {id,hit} of require('./'+file)){
    if(mode==='all'||id.startsWith('top'))queue.push({file,id,hit})
  }
}
async function worker(index){
  while(queue.length){
    const {file,id,hit}=queue.shift()
    await new Promise((resolve,reject)=>{
      const child=spawn(process.execPath,['--no-node-snapshot','bench.cjs',id,'5500',file],{
        env:{...process.env,BENCH_PORT:String(25251+index)},windowsHide:true,stdio:'inherit'
      })
      child.once('error',reject)
      child.once('exit',code=>code===0?resolve():reject(Error(id+' failed, code '+code)))
    })
    const {milestones,firstError}=JSON.parse(fs.readFileSync('results/'+id+'.json','utf8'))
    assert.equal(firstError,null)
    results.push({id,estimate:hit,actual:milestones.rcl3})
  }
}
Promise.all(Array.from({length:jobs},(_,i)=>worker(i))).then(()=>{
  console.table(results.sort((a,b)=>(a.actual??Infinity)-(b.actual??Infinity)))
  if(mode==='all')run('pack')
}).catch(e=>{queue.length=0;console.error(e);process.exitCode=1})
