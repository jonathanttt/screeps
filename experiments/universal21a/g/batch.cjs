'use strict'
const fs=require('node:fs'),{spawn}=require('node:child_process'),{seeds}=require('../f/match.cjs')
process.chdir(__dirname)
const slots=Number(process.argv[2]||6)
for(const dir of ['results','scratch'])fs.mkdirSync(dir,{recursive:true})
const jobs=[]
function add(s,i,v){
 const n=12000,id=[v,s,i,n].join('-')
 if(!fs.existsSync('results/'+id+'.json')&&!fs.existsSync('results/'+id+'.json.lock'))jobs.push({s,i,v,n,id})
}
seeds.forEach((s,i)=>{add(s,i,'E');add(s,i,'F')})
async function start(k){
 while(jobs.length){
   const {s,i,v,n,id}=jobs.shift()
   const fd=fs.openSync('scratch/'+id+'.log','w')
   const child=spawn(process.execPath,['--no-node-snapshot','run.cjs',i,n,40900+k,s,v],{stdio:['ignore',fd,fd],windowsHide:true})
   fs.closeSync(fd)
   const code=await new Promise(r=>child.on('exit',r))
   console.log(new Date().toISOString(),id,code)
   if(code!==0){process.exitCode=1;break}
 }
}
Promise.all(Array.from({length:slots},(_,k)=>start(k)))
