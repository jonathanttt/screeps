'use strict'
// Run locally, one world at a time. Original traces stay out of git.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const {spawnSync} = require('node:child_process')
const {compile,hash} = require('./lab/base.cjs')
const {modules} = compile()
const output = path.join(__dirname,'lab/results')
fs.mkdirSync(output,{recursive:true})
const port = Number(process.argv[2] || 38874)
const ticks = Number(process.argv[3]||900)
assert([900,1500].includes(ticks))
const results=[]
const cases = ticks === 1500 ? [['block','BASE'],['block','tower'],['block','probe']] : [['siege','BASE'],['siege','buffer'],['siege','contain'],
  ['block','BASE'],['block','buffer'],['peace','BASE'],['peace','buffer'],['siege','tower'],['block','tower'],['peace','tower']]
for (const [scenario,arm] of cases) {
  const variant=arm==='BASE'?'BASE':'TEST'
  const patch=arm==='BASE'?'-':arm==='buffer'?'../patch.cjs':'../'+arm+'.cjs'
  const plan=arm==='BASE'?modules:require(path.join(__dirname,'lab',patch)).apply(modules)
  const digest=hash(JSON.stringify(plan))
  const dest=path.join(output,arm+'-'+scenario+'-'+ticks+'.json')
  if(!fs.existsSync(dest)) {
    const task=spawnSync(process.execPath,['--no-node-snapshot','lab/run.cjs',variant,ticks,port,patch,scenario],
      {cwd:__dirname,windowsHide:true,encoding:'utf8'})
    if(task.status!==0)throw Error(task.stderr+' '+task.stdout.slice(-512))
    const file=path.join(output,variant+'-'+scenario+'-'+ticks+'.json')
    if(file!==dest)fs.renameSync(file,dest)
  }
  const r=JSON.parse(fs.readFileSync(dest))
  assert.equal(r.code,digest)
  assert.equal(r.engine,'4.4.3')
  assert.equal(r.scenario,scenario)
  assert.equal(r.limit,ticks)
  assert.equal(r.frames.at(-1).tick,ticks)
  const ready=r.frames.find(f=>f.tick===539)
  const item={scenario,arm,engine:r.engine,code:r.code,at539:{towers:ready.towers,stock:ready.stock},...r.summary}
  console.log(JSON.stringify(item))
  results.push(item)
}
fs.writeFileSync(path.join(__dirname,ticks===900?'scores.json':'reopen.json'), JSON.stringify(results,null,2)+'\n')
