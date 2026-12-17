const {spawn}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path')
process.chdir(__dirname)
const ticks=Number(process.argv[2] || 5000)
if(!Number.isSafeInteger(ticks)||ticks<150||ticks>100000)throw Error('Expected 150–100000 ticks')
const dir=path.join('results',new Date().toISOString().replaceAll(/[:.]/g,'-'))
fs.mkdirSync(dir,{recursive:true})
fs.mkdirSync('server',{recursive:true})
console.log(dir)
function job(scenario,version){
  const n=scenario==='cold'?150:ticks
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,['--no-node-snapshot','bench.cjs',version,scenario,n,dir],{stdio:'inherit',windowsHide:true})
    child.on('error',reject)
    child.on('exit',code=>code===0?resolve():reject(Error(scenario+' '+version+' failed: '+code)))
  })
}
const pair=s=>Promise.all((s==='cold'?['original','v1']:['original','v1','logfix']).map(v=>job(s,v)))
async function main(){
  await pair('cold')
  await Promise.all([pair('plain'),pair('ridge')])
  require('./report.cjs')(dir)
}
main().catch(e=>{console.error(e);process.exitCode=1})
