'use strict'
// Borrow a verified idle challenge slot until a single study finishes. The
// defend queue waits on this port only. Other ports can advance independently.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
function marker(port){
  assert(Number.isInteger(port)&&port>=39000&&port<41000)
  return path.join(__dirname,'scratch','spare-'+port+'.pid')
}
function wait(port){
  const file=marker(port)
  while(fs.existsSync(file)){
    let owner
    try{owner=Number(fs.readFileSync(file,'utf8'))}catch(e){if(e.code==='ENOENT')break;throw e}
    if(Number.isSafeInteger(owner)&&owner>0){
      try{process.kill(owner,0)}catch(e){if(e.code==='ESRCH')return;throw e}
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,3000)
  }
}
function run(port){
  const file=marker(port)
  const os=require('node:os')
  os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
  fs.writeFileSync(file,String(process.pid),{flag:'wx'})
  try{require('./expansion.cjs').worker(port,1,'lease')}
  finally{if(fs.readFileSync(file,'utf8')===String(process.pid))fs.unlinkSync(file)}
}
if(require.main===module)run(+process.argv[2])
module.exports={wait}
