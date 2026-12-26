'use strict'
const fs=require('fs'),{spawn}=require('child_process'),{seeds}=require('../i/match.cjs')
process.chdir(__dirname)
const [name,slots,port,...cases]=process.argv.slice(2)
for(const dir of ['scratch','results'])fs.mkdirSync(dir,{recursive:true})
const limit=Number(process.env.K_TICKS||20000)
const queue=cases.flatMap(mode=>seeds.map((seed,i)=>[name+'_'+mode,seed,i]))
const jobs=queue.filter(([v,s,i])=>{
 require('./scenarios.cjs').match(s,i,v)
 const f='results/'+[v,s,i,limit].join('-')+'.json'
 return !fs.existsSync(f)&&!fs.existsSync(f+'.lock')
})
async function worker(slot){
 while(jobs.length){
   const [v,seed,i]=jobs.shift(),id=[v,seed,i,limit].join('-')
   if(fs.existsSync('results/'+id+'.json')||fs.existsSync('results/'+id+'.json.lock'))continue
   const fd=fs.openSync('scratch/'+id+'.log','w')
   const child=spawn(process.execPath,['--no-node-snapshot','run.cjs',i,limit,Number(port)+slot,seed,v],{stdio:['ignore',fd,fd],windowsHide:true})
   fs.closeSync(fd)
   const code=await new Promise(res=>child.on('exit',res))
   console.log(new Date().toISOString(),id,code)
   if(code!==0||!fs.existsSync('results/'+id+'.json'))process.exitCode=1
 }
}
Promise.all(Array.from({length:Number(slots)},(_,i)=>worker(i)))
