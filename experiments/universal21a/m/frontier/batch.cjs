'use strict'
const fs=require('node:fs'),{spawnSync}=require('node:child_process')
process.chdir(__dirname)
fs.mkdirSync('../scratch',{recursive:true})
const runs=['reinvest','home','one','portfolio'].flatMap(m=>['renew','defend'].map(s=>[m,s]))
if(process.argv.includes('--reverse'))runs.reverse()
for(const [mode,scenario] of runs){
 const key='front-'+scenario+'-'+mode
 if(fs.existsSync('data/'+key+'.json'))continue
 const lock='../scratch/'+key+'.lock'
 try{fs.closeSync(fs.openSync(lock,'wx'))}catch(e){if(e.code==='EEXIST')continue;throw e}
 console.log(new Date().toISOString(),key)
 const result=spawnSync(process.execPath,['--no-node-snapshot','bench.cjs',mode,scenario,process.argv[2]||40816],{encoding:'utf8',windowsHide:true})
 fs.unlinkSync(lock)
 fs.writeFileSync('../scratch/'+key+'.log',result.stdout+result.stderr)
 if(result.status!==0)throw Error(result.stderr)
 console.log(result.stdout.trim().split('\n').at(-1))
}
