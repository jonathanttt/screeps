'use strict'
// Run after both the four-player defense and Wing schedules have closed.
// The flag stops admission of new games. Never claim interrupted files.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawn}=require('node:child_process')
const assert=require('node:assert/strict')
const file=(...p)=>path.join(__dirname,...p)
const study=(process.argv[2]==='slot'?process.argv[4]:process.argv[5])||'masters'
if(require.main===module)assert(['masters','dividend','relief','lifeline','landing','succession','harbor','pace','anchor'].includes(study))
const flag=file('scratch',study+'.enabled')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
function verify(){
  const deps=[['../four','defend.lock.json'],['.','wing-lock.json'],['.','picket-lock.json']]
  if(study!=='masters')deps.push(['.','masters-lock.json'])
  if(study==='anchor')deps.push(['.','pace-lock.json'])
  if(study==='pace')deps.push(['.','harbor-lock.json'])
  if(study==='harbor'||study==='pace')deps.push(['.','succession-lock.json'])
  if(study==='succession'||study==='harbor')deps.push(['.','landing-lock.json'])
  if(study==='landing'||study==='succession')deps.push(['.','lifeline-lock.json'])
  if(study==='lifeline'||study==='landing')deps.push(['.','relief-lock.json'])
  if(study==='relief'||study==='lifeline')deps.push(['.','dividend-lock.json'])
  for(const [dir,name] of deps){
    const jobs=require(file(dir,name))
    for(const j of jobs){
      const log=file(dir,'results',j.id+'.json.gz')
      assert(fs.existsSync(log)&&!fs.existsSync(log+'.lock'),j.id+' not final')
    }
  }
  for(const dir of ['.','../four']){
    assert(!fs.readdirSync(file(dir,'results')).some(f=>f.endsWith('.lock')),'engine slot occupied')
  }
  const masters=require('./'+study+'.cjs')
  const jobs=masters.plan()
  require('./pool.cjs').saveOnce(study+'-lock.json',jobs)
  return jobs
}
async function run(n,base){
  assert(Number.isInteger(n)&&n>0&&n<=4)
  assert(Number.isInteger(base)&&base>=39000&&base+n<=41000)
  os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
  if(!fs.existsSync(flag))throw Error(study+'.enabled missing')
  const jobs=verify()
  console.log('Certified finalists',jobs[0].versions)
  async function lane(k){
    await sleep(6000*k)
    if(!fs.existsSync(flag))return
    const child=spawn(process.execPath,[__filename,'slot',base+k,study],{windowsHide:true,stdio:'inherit'})
    const exit=await new Promise((ok,fail)=>{child.once('exit',ok);child.once('error',fail)})
    assert.equal(exit,0,'slot '+k)
  }
  await Promise.all(Array.from({length:n},(_,i)=>lane(i)))
  if(!fs.existsSync(flag))return
  const report=require('./'+study+'-results.json')
  assert.equal(report.rows.length,32)
  console.log('Repeat',report.repeat,'20 percent',report.byTwenty)
}
if(require.main===module){
  const [, ,command,arg='4',port='39720']=process.argv
  if(command==='slot')require('./expansion.cjs').worker(+arg,Infinity,study)
  else if(command==='run')run(+arg,+port).catch(e=>{console.error(e);process.exitCode=1})
  else throw Error('Use masters-run.cjs run [slots] [port] [masters|dividend|relief|lifeline|landing|succession|harbor|pace|anchor]')
}
module.exports={verify}
