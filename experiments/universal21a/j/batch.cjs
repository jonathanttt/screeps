'use strict'
const fs=require('node:fs'),{spawn}=require('node:child_process')
const {seeds}=require('../f/match.cjs')
process.chdir(__dirname)
for(const dir of ['results','scratch'])fs.mkdirSync(dir,{recursive:true})
const limit=Number(process.argv[2]||20000)
const port=Number(process.env.J_PORT||40700)
seeds.forEach((seed,i)=>{
 const id=['J',seed,i,limit].join('-')
 const dest='results/'+id+'.json'
 if(fs.existsSync(dest)||fs.existsSync(dest+'.lock')){console.log('Skipping existing',id);return}
 const fd=fs.openSync('scratch/'+id+'.log','w')
 const child=spawn(process.execPath,['--no-node-snapshot','run.cjs',i,limit,port+i,seed,'J'],{stdio:['ignore',fd,fd],windowsHide:true})
 fs.closeSync(fd)
 child.on('exit',code=>{
   console.log(new Date().toISOString(),id,code)
   if(code!==0||!fs.existsSync(dest))process.exitCode=1
 })
})
