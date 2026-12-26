'use strict'
const {spawn}=require('node:child_process'),fs=require('node:fs'),path=require('node:path')
process.chdir(path.resolve(__dirname,'..'))
const cases=require('./cases.cjs')
const [v,slots='5',...keys]=process.argv.slice(2)
const list=keys.length?keys:Object.keys(cases).filter(k=>v==='C'?!cases[k].patrol:v==='P'?cases[k].patrol:true)
const build=require(v==='A'||v==='P'?'../build.cjs':'../../universalc/build.cjs').compile('E53N17').manifest.version
const grid=v==='sweep'
const plans=Array.from({length:8},(_,k)=>k.toString(2).padStart(3,'0').replaceAll('0','G').replaceAll('1','S'))
const jobs=grid?plans.filter(v=>!keys.length||keys.includes(v)):list.filter(id=>{
 const f='results/'+v+'-'+id+'-'+cases[id].n+'.json'
 return !fs.existsSync(f)||JSON.parse(fs.readFileSync(f)).build!==build
})
async function worker(){
 while(jobs.length){
  const pick=jobs.shift(),id=grid?'savings':pick,version=grid?pick:v,port=v==='P'?39920+Object.keys(cases).indexOf(id):grid?39962+plans.indexOf(pick):(v==='A'?39940:39900)+Object.keys(cases).indexOf(id)
  const fd=fs.openSync(version+'-'+id+'.log','w')
  const sub=spawn(process.execPath,['--no-node-snapshot','lab/run.cjs',version,id,''+port],{stdio:['ignore',fd,fd],windowsHide:true})
  fs.closeSync(fd)
  const code=await new Promise(resolve=>sub.on('exit',resolve))
  console.log(new Date().toISOString(),version,id,code);if(code!==0)process.exitCode=1
 }
}
Promise.all(Array.from({length:+slots},()=>worker()))
