'use strict'
// Isolate a new seed from both the published scoreboard and raw rerun files.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {execFileSync}=require('node:child_process')
const assert=require('node:assert/strict')
const {generate,plan}=require('./world.cjs')
function start(seed,jobs,previewOnly=false){
  assert(Number.isInteger(seed)&&seed>0&&seed<=0xffffffff,'Expected a positive 32-bit seed')
  assert(Number.isInteger(jobs)&&jobs>=1&&jobs<=8,'Expected 1 to 8 parallel sessions')
  const world=generate(seed)
  console.log('Seed',seed)
  for(const mode of ['center','local','trade','upgrade','rush']){
    const {spawn,costs,candidateCount}=plan(world,mode)
    console.log(mode,JSON.stringify({spawn,costs,candidateCount}))
  }
  if(previewOnly)return
  const parent=path.join(__dirname,'results')
  fs.mkdirSync(parent,{recursive:true})
  const root=fs.mkdtempSync(path.join(parent,'search-'+seed+'-'))
  const cwd=path.join(root,'experiments','v8'),site=path.join(root,'docs')
  fs.mkdirSync(cwd,{recursive:true})
  fs.mkdirSync(site)
  for(const name of ['adaptive.js','flow.js','equip.js','equipment.cjs','bench.cjs','world.cjs','layout.cjs',
    'plans.cjs','run.cjs','pack.cjs','results.test.cjs','modules.cjs']){
    fs.copyFileSync(path.join(__dirname,name),path.join(cwd,name))
  }
  fs.writeFileSync(path.join(cwd,'seeds.json'),JSON.stringify([seed])+'\n')
  const reference=path.resolve(__dirname,'../../docs')
  for(const name of ['v8.js','v8.css','v3.css','v5.css','v7.css','room-view.js'])
    fs.copyFileSync(path.join(reference,name),path.join(site,name))
  const html=fs.readFileSync(path.join(reference,'v8.html'),'utf8')
    .replace(/<script defer src="v8-long.js"><\/script>/,'')
    .replace(/href="(\.\/|v7.html|simulator.html)"/g,'href="https://jonathanttt.github.io/screeps/$1"')
  fs.writeFileSync(path.join(site,'v8.html'),html)
  console.log('Output',root)
  const options={cwd,stdio:'inherit',windowsHide:true}
  execFileSync(process.execPath,['run.cjs','all',String(jobs)],options)
  execFileSync(process.execPath,['--test','results.test.cjs'],options)
  console.log('Open',path.join(site,'v8.html'))
}
if(require.main===module){
  const args=process.argv.slice(2).filter(v=>v!=='--preview')
  start(args[0]?Number(args[0]):crypto.randomInt(10000,100000),Number(args[1]||2),process.argv.includes('--preview'))
}
module.exports=start
