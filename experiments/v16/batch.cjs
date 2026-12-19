'use strict'
// One independent mock server per job. Reuse only verified, complete outputs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawn,execFileSync}=require('node:child_process')
const {file,validate,compact}=require('./pack.cjs')
const {check}=require('./draw.cjs')
const root=path.join(__dirname,'runs')
const jobs=Number(process.argv[2]||2),firstPort=Number(process.argv[3]||33300)
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function enoughMemory(){
  if(process.platform!=='win32')return true
  const raw=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
    '$s=Get-CimInstance Win32_OperatingSystem;Write-Output $s.FreeVirtualMemory; Write-Output $s.FreePhysicalMemory'],
    {windowsHide:true,encoding:'utf8',timeout:30000})
  const [commit,ram]=raw.trim().split(/\s+/).map(Number)
  return commit>=1850000 && ram>550000
}
function runOne(v,s,port){
  const log=path.join(root,v+'-'+s+'.log')
  const fd=fs.openSync(log,'ax')
  const child=spawn(process.execPath,[path.join(__dirname,'run.cjs'),v,String(s),String(port)],
    {cwd:__dirname,windowsHide:true,stdio:['ignore',fd,fd]})
  fs.closeSync(fd)
  return new Promise((ok,fail)=>{
    child.once('error',fail)
    child.once('exit',code=>code===0?ok():fail(Error('Worker exit '+code+' see '+log)))
  })
}
function verify(v,s){
  const r=compact(JSON.parse(fs.readFileSync(file(s,v))))
  validate(r,s,v)
  console.log('OK',v,s,r.end,r.players.map(p=>p.milestones.rcl5??'timeout'))
}
async function main(){
  const spec=check()
  assert(Number.isInteger(jobs)&&jobs>0&&jobs<=20)
  assert(Number.isInteger(firstPort)&&firstPort>1024&&firstPort<65515)
  fs.mkdirSync(root,{recursive:true})
  const todo=spec.seeds.flatMap(s=>spec.variants.map(v=>[v,s]))
  const running=new Set()
  let index=0
  while(index<todo.length){
    const [v,s]=todo[index]
    if(fs.existsSync(file(s,v))){verify(v,s);index++;continue}
    if(running.size>=jobs){await Promise.race(running);continue}
    if(running.size&&!enoughMemory()){
      await Promise.race([pause(25000),...running]);continue
    }
    const port=firstPort+index++
    console.log('Start',v,s,port,new Date().toISOString())
    const active=runOne(v,s,port).then(()=>verify(v,s)).catch(e=>{
      console.error(v,s,e.message);process.exitCode=1
    }).finally(()=>running.delete(active))
    running.add(active)
    if(index<todo.length)await pause(12000)
  }
  await Promise.all(running)
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1})
