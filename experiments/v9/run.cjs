'use strict'
const {spawn,execFileSync}=require('node:child_process')
const assert=require('node:assert/strict')
const jobs=Number(process.argv[2]||2)
const port=Number(process.env.FIRST_PORT||26951)
const queue=[...require('./cases.cjs').ids]
assert(Number.isInteger(jobs)&&jobs>=1&&jobs<=4,'node run.cjs [1..4]')
assert(Number.isInteger(port)&&port>=1024&&port+jobs<=65536)
process.chdir(__dirname)
const test=name=>execFileSync(process.execPath,['--test',name],{stdio:'inherit',windowsHide:true})
async function worker(i) {
  while(queue.length){
    const id=queue.shift()
    await new Promise((resolve,reject)=>{
      const child=spawn(process.execPath,['--no-node-snapshot','bench.cjs',String(id),'70000',String(port+i)],
        {windowsHide:true,stdio:'inherit'})
      child.once('error',reject)
      child.once('exit',code=>code===0?resolve():reject(Error('seed '+id+' failed: '+code)))
    })
  }
}
async function main(){
  test('grid.test.cjs')
  await Promise.all(Array.from({length:jobs},(_,i)=>worker(i)))
  require('./pack.cjs').pack()
  test('results.test.cjs')
}
main().catch(e=>{console.error(e);process.exitCode=1})
