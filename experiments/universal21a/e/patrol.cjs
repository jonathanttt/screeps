'use strict'
// Queue the original three seats for paired threat controls. Optional --after
// shares six engine slots with the 18-game batch as each final worker exits.
const {spawn}=require('node:child_process'),fs=require('node:fs')
const {seeds}=require('./match.cjs')
process.chdir(__dirname)
for(const dir of ['results','scratch'])fs.mkdirSync(dir,{recursive:true})
const jobs=seeds.flatMap((s,i)=>[...'PRT'].map(v=>({s,i,v,id:[v,s,i,6000].join('-')})))
const slots=new Set(),after=process.argv.includes('--after')
let failures=0
function schedule(){
 const files=fs.readdirSync('results')
 const limit=after?Math.max(0,files.filter(f=>/^[DE]-.*-12000\.json$/.test(f)).length-12):6
 for(let n=0;n<limit&&jobs.length;n++){
   if(slots.has(n))continue
   const {s,i,v,id}=jobs.shift()
   if(fs.existsSync('results/'+id+'.json')||fs.existsSync('results/'+id+'.json.lock'))continue
   slots.add(n)
   const fd=fs.openSync('scratch/'+id+'.log','w')
   const p=spawn(process.execPath,['--no-node-snapshot','run.cjs',i,6000,40730+n,s,v],{stdio:['ignore',fd,fd],windowsHide:true,env:{...process.env,TRACE_PATROL:'1'}})
   fs.closeSync(fd)
   p.on('exit',code=>{
     slots.delete(n);console.log(new Date().toISOString(),id,code)
     if(code!==0){failures++;process.exitCode=1}
   })
 }
 if(!jobs.length||failures||Date.now()>stop)clearInterval(timer)
}
const stop=Date.now()+2*60*60*1000
const timer=setInterval(schedule,3500)
schedule()
