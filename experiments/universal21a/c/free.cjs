'use strict'
const fs=require('fs'),{spawn}=require('child_process'),{seeds}=require('./match.cjs')
process.chdir(__dirname)
for(const dir of ['results','scratch'])fs.mkdirSync(dir,{recursive:true})
async function run(){
 for(const [i,s] of seeds.entries()){
   const id=['N',s,i,12000].join('-')
   if(fs.existsSync('results/'+id+'.json'))continue
   const fd=fs.openSync('scratch/'+id+'.log','w')
   const worker=spawn(process.execPath,['--no-node-snapshot','run.cjs',i,12000,40550+i,s,'N'],{stdio:['ignore',fd,fd],windowsHide:true})
   fs.closeSync(fd)
   const code=await new Promise(r=>worker.on('exit',r))
   console.log(id,code)
   if(code!==0)throw Error('Trial failed')
 }
}
run()
