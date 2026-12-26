'use strict'
const fs=require('fs'),{spawn}=require('child_process')
process.chdir(__dirname)
const seeds=[826738,146581,702912,966945]
const [list='ABCDIGEH',count='5',start='40100',duration='auto',filter='',pending='']=process.argv.slice(2)
fs.mkdirSync('results',{recursive:true});fs.mkdirSync('scratch',{recursive:true})
const jobs=[]
for(const s of seeds)for(const r of [0,1,2])for(const v of list){
  const limit=duration==='auto'?('EGH'.includes(v)?1500:3000):Number(duration)
  const id=[v,s,r,limit].join('-')
  if(!fs.existsSync('results/'+id+'.json')&&id.includes(filter))jobs.push({s,r,v,id,limit})
}
async function run(i){
 while(jobs.length){
  if(pending==='fill'&&i>0){
    while(fs.readdirSync('results').filter(n=>/^[CDEG]-\d+-\d-(3000|1500)\.json$/.test(n)).length<43+i)await new Promise(r=>setTimeout(r,3000))
  }
  if(!jobs.length)break
  const {s,r,v,id,limit}=jobs.shift()
  const fd=fs.openSync('scratch/'+id+'.log','w')
  const worker=spawn(process.execPath,['--no-node-snapshot','run.cjs',r,limit,+start+i,s,v],{stdio:['ignore',fd,fd],windowsHide:true})
  fs.closeSync(fd)
  const code=await new Promise(resolve=>worker.once('exit',resolve))
  console.log(new Date().toISOString(),id,code,jobs.length)
  if(code!==0){process.exitCode=1;break}
 }
}
Promise.all(Array.from({length:+count},(_,i)=>run(i)))
