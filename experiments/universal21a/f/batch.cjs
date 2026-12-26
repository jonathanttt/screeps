'use strict'
const fs=require('node:fs'),{spawn}=require('node:child_process'),{seeds}=require('./match.cjs')
process.chdir(__dirname)
const slots=Number(process.argv[2]||6)
const pilot=process.argv.includes('--pilot')
for(const dir of ['results','scratch'])fs.mkdirSync(dir,{recursive:true})
const jobs=[]
function add(s,i,v){
 const n=v==='F'?12000:6000,id=[v,s,i,n].join('-')
 if(!fs.existsSync('results/'+id+'.json')&&!fs.existsSync('results/'+id+'.json.lock'))jobs.push({s,i,v,n,id})
}
if(pilot)seeds.forEach((s,i)=>add(s,i,'B'))
else {
seeds.forEach((s,i)=>add(s,i,'F'))
seeds.forEach((s,i)=>add(s,i,'H'))
for(const v of 'PV')seeds.forEach((s,i)=>add(s,i,v))
seeds.forEach((s,i)=>{for(let j=0;j<3;j++)if(j!==i)add(s,j,'F')})
seeds.forEach((s,i)=>add(s,i,'T'))
}
async function start(k){
 while(jobs.length){
   const {s,i,v,n,id}=jobs.shift()
   const fd=fs.openSync('scratch/'+id+'.log','w')
   const child=spawn(process.execPath,['--no-node-snapshot','run.cjs',i,n,(pilot?40821:40800)+k,s,v],{stdio:['ignore',fd,fd],windowsHide:true})
   fs.closeSync(fd)
   const code=await new Promise(r=>child.on('exit',r))
   console.log(new Date().toISOString(),id,code)
   if(code!==0){process.exitCode=1;break}
 }
}
Promise.all(Array.from({length:slots},(_,k)=>start(k)))
