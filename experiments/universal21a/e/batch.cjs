'use strict'
const fs=require('fs'),{spawn}=require('child_process'),{seeds}=require('./match.cjs')
process.chdir(__dirname)
const [slots='4',first='0',step='1',ports='40700',limit='12000']=process.argv.slice(2)
for(const dir of ['results','scratch'])fs.mkdirSync(dir,{recursive:true})
const list=[]
for(const s of seeds)for(let i=0;i<3;i++)for(const v of 'DE'){
 const id=[v,s,i,limit].join('-')
 list.push({s,i,v,id})
}
list.sort((a,b)=>Number(seeds.indexOf(b.s)===b.i)-Number(seeds.indexOf(a.s)===a.i))
const jobs=list.filter((job,k)=>k%+step===+first&&!fs.existsSync('results/'+job.id+'.json'))
const reverse=process.argv.includes('--reverse')
if(reverse)jobs.reverse()
async function start(n){
 while(jobs.length){
   const {s,i,v,id}=jobs.shift()
   if(fs.existsSync('results/'+id+'.json')||fs.existsSync('results/'+id+'.json.lock'))continue
   const fd=fs.openSync('scratch/'+(reverse?'extra-':'')+id+'.log','w')
   const child=spawn(process.execPath,['--no-node-snapshot','run.cjs',i,limit,+ports+n,s,v],{stdio:['ignore',fd,fd],windowsHide:true})
   fs.closeSync(fd)
   const code=await new Promise(r=>child.on('exit',r))
   console.log(new Date().toISOString(),id,code)
   if(code!==0){process.exitCode=1;break}
 }
}
Promise.all(Array.from({length:+slots},(_,i)=>start(i)))
