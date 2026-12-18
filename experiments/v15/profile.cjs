'use strict'
// Isolate engine stepping from observation, ledger checks and replay writes.
// Time an unmodified prefix of the 70k decision sequence in a private directory.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const [port='32812',count='3000']=process.argv.slice(2)
assert(Number.isInteger(+port)&&+port>1024&&+port<65536)
assert(Number.isInteger(+count)&&+count>=500&&+count<=70000&&+count%500===0)
const runs=path.join(__dirname,'runs')
fs.mkdirSync(runs,{recursive:true})
const dir=fs.mkdtempSync(path.join(runs,'profile-'))
const grace=path.join(dir,'grace.cjs')
fs.writeFileSync(grace,"module.exports=config=>{if(config.engine)config.engine.mainLoopResetInterval=180000}")
fs.writeFileSync(path.join(dir,'mods.json'),JSON.stringify({mods:[grace],bots:{}}))
let src=fs.readFileSync(path.join(__dirname,'bench.cjs'),'utf8').replaceAll('\r\n','\n')
function patch(key,value){
  assert.equal(src.split(key).length,2,key)
  src=src.replace(key,()=>value)
}
patch("require('./outage.cjs')","require('../../outage.cjs')")
patch("require('../v9/cases.cjs')","require('../../../v9/cases.cjs')")
patch("require('./plan.cjs')","require('../../plan.cjs')")
patch('config(ticks!==70000)','config(false)')
patch('for(let tick=1;tick<=ticks;tick++){',`let begin=performance.now(),engine=0,previous=begin,step=0
 for(let tick=1;tick<=ticks;tick++){`)
patch('await server.tick()',`const before=performance.now()
   await server.tick()
   const elapsed=performance.now()-before
   step+=elapsed;engine+=elapsed`)
patch('   if(stopped)break\n }\n assert.equal(Number(await w.gameTime)',`   if(tick%500===0){
     const now=performance.now()
     console.log('WINDOW',tick,'engine ms/tick',step/500,'observer ms/tick',(now-previous-step)/500)
     previous=now;step=0
   }
 }
 const total=performance.now()-begin
 console.log('TOTAL',JSON.stringify({ticks,engineMs:engine,observerMs:total-engine,enginePercent:100*engine/total}))
 assert.equal(Number(await w.gameTime)`)
const f=path.join(dir,'timed.cjs')
fs.writeFileSync(f,src)
const result=require('node:child_process').spawnSync(process.execPath,['--no-node-snapshot',f,'v15','906579-open',count,port],{cwd:dir,stdio:'inherit',windowsHide:true})
if(result.error)throw result.error
process.exitCode=result.status??1
