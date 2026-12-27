'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const {key,match}=require('./engine/match.cjs')
const draw=require('./draw.json')
const rounds={train:{maps:draw.train,ticks:10000},round1:{maps:draw.round1,ticks:20000},round2:{maps:draw.round2,ticks:20000}}
function plan(group,challengers,champion) {
  const batch=rounds[group]
  assert(batch && new Set(challengers).size===challengers.length)
  const result=[]
  for(const {seed,rotation} of batch.maps)for(const a of challengers)for(const leg of [0,1]){
    const id=[key(a,champion,leg),seed,rotation,batch.ticks].join('-')
    const normalized=match(seed,rotation,leg,a,champion).league.normalized
    if(leg)assert.deepEqual(result.at(-1).normalized,normalized)
    result.push({id,seed,rotation,leg,a,b:champion,ticks:batch.ticks,normalized})
  }
  return result
}
const base=path.join(__dirname,'engine')
const directory=path.join(base,'results'),logdir=path.join(base,'scratch')
async function run(group,challengers,champion,slots,port){
  assert(Number.isInteger(slots)&&slots>=1&&slots<=10)
  assert(Number.isInteger(port)&&port>=39000&&port+slots<=41000)
  for(const dir of [directory,logdir])fs.mkdirSync(dir,{recursive:true})
  const queue=plan(group,challengers,champion)
  const file=path.join(__dirname,[group,challengers.join('-'),champion].join('-')+'.lock.json')
  if(fs.existsSync(file))assert.deepEqual(JSON.parse(fs.readFileSync(file)),queue,'program changed')
  else fs.writeFileSync(file,JSON.stringify(queue,null,2)+'\n',{flag:'wx'})
  async function worker(i){
    await new Promise(r=>setTimeout(r,2200*i))
    while(queue.length){
      const {id,seed,rotation,leg,a,b,ticks,normalized}=queue.shift()
      const final=path.join(directory,id+'.json.gz')
      if(fs.existsSync(final)||fs.existsSync(final+'.lock'))continue
      const stream=fs.openSync(path.join(logdir,id+'.log'),'a')
      const child=spawn(process.execPath,['--no-node-snapshot','run.cjs',seed,rotation,leg,a,b,ticks,port+i],{
        windowsHide:true,cwd:base,env:{...process.env,LEAGUE_LOCK:JSON.stringify(normalized)},stdio:['ignore',stream,stream]})
      fs.closeSync(stream)
      console.log('start',id,child.pid,new Date().toISOString())
      const exit=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('exit',resolve)})
      if(exit!==0||!fs.existsSync(final)){process.exitCode=1;console.error('failed',id,exit);return}
      console.log('complete',id)
    }
  }
  await Promise.all(Array.from({length:slots},(_,i)=>worker(i)))
}
if(require.main===module){
 const [group,a,b,n='2',port='39810']=process.argv.slice(2)
 run(group,a.split(','),b,+n,+port).catch(e=>{console.error(e);process.exitCode=1})
}
module.exports={run,plan,rounds,base,directory,logdir}
