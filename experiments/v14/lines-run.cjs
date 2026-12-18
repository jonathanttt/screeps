'use strict'
const fs=require('node:fs'),path=require('node:path')
const {trials}=require('./lines.cjs')
const seed=+process.argv[2],port=+process.argv[3]
if(!trials.includes(seed)||!Number.isInteger(port))throw Error('node lines-run.cjs <seed> <port>')
// Reuse the same tick observer, server process tree, cap and map. Keep the
// trial name, plan and output directory disjoint from the official blind set.
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replaceAll('\r\n','\n')
const run=read('run.cjs').replaceAll('plan.cjs','lines.cjs')
const observer=read('blind-observer.cjs')
  .replace("const lock=require('./'+(process.argv[6]==='--blind'?'blind':'training')+'-seeds.json')","const lock={seeds:require('./lines.cjs').trials,mode:'open',limit:40000}")
  .replace("require('./plan.cjs').variants","require('./lines.cjs').variants")
const temp=path.join(__dirname,'runs','lines')
fs.mkdirSync(temp,{recursive:true})
// Both scripts are local trusted Node programs from this pinned worktree.
function compile(src){
 const mod={exports:{}}
 new Function('require','module','__dirname',src)(require,mod,__dirname)
 return mod.exports
}
process.argv=[process.execPath,__filename,'lines',seed+'-open','40000',String(port)]
const measure=compile(observer)
new Function('require','__dirname',run)(id=>id==='./blind-observer.cjs'?measure:require(id),__dirname)
