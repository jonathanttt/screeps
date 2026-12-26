'use strict'
const fs=require('node:fs'),{spawn}=require('node:child_process'),{seeds}=require('../f/match.cjs')
process.chdir(__dirname)
const slots=Number(process.argv[2]||6)
for(const dir of ['results','scratch'])fs.mkdirSync(dir,{recursive:true})
const jobs=[]
function add(s,i,v){
 const n=20000,id=[v,s,i,n].join('-')
 if(!fs.existsSync('results/'+id+'.json')&&!fs.existsSync('results/'+id+'.json.lock'))jobs.push({s,i,v,n,id})
}
const args=process.argv.slice(3)
const variants=args.length?args:['I0','I1','I2','P','C','I3','I4']
for(const v of variants){
 if(!/^(I[0-4]|P|C)$/.test(v))throw Error(v)
 seeds.forEach((s,i)=>add(s,i,v))
}
async function start(k){
 while(jobs.length){
   const {s,i,v,n,id}=jobs.shift()
   if(fs.existsSync('results/'+id+'.json')||fs.existsSync('results/'+id+'.json.lock'))continue
   const fd=fs.openSync('scratch/'+id+'.log','w')
   const child=spawn(process.execPath,['--no-node-snapshot','run.cjs',i,n,Number(process.env.I_PORT||40500)+k,s,v],{stdio:['ignore',fd,fd],windowsHide:true})
   fs.closeSync(fd)
   const code=await new Promise(r=>child.on('exit',r))
   console.log(new Date().toISOString(),id,code)
   if(code!==0){process.exitCode=1}
 }
}
Promise.all(Array.from({length:slots},(_,k)=>start(k)))
