'use strict'
const fs=require('node:fs')
// A host wake can invalidate isolates or fire overdue timers. Only mark an
// actual timeout adjacent to a long wall-clock gap as retryable.
const retryCode=75
function detector(now=Date.now){
  let prior=now(),wake=null
  function pulse(){
    const t=now()
    if(t-prior>=90000)wake=t
    prior=t
    return t
  }
  function code(e){
    const t=pulse()
    return wake!==null&&t-wake<=15000&&/Engine stalled|Script execution timed out|CPU limit reached/i.test(String(e))?retryCode:1
  }
  return {pulse,code}
}
function again(code,attempt,file){
  return code===retryCode&&attempt===0&&!fs.existsSync(file)&&!fs.existsSync(file+'.lock')
}
function preserve(base){
  const suffix='.interrupted-'+Date.now()
  for(const ext of ['.log','.frames','.partial.json.gz']){
    const file=base+ext
    if(fs.existsSync(file))fs.renameSync(file,file+suffix)
  }
}
module.exports={detector,again,preserve,retryCode}
