'use strict'
// Restore only the published replays. No engine install or npm packages needed.
const fs=require('node:fs'),path=require('node:path')
const {execFileSync}=require('node:child_process')
const {createHash}=require('node:crypto')
const docs=path.resolve(__dirname,'../../docs/v9')
const hash=b=>createHash('sha256').update(b).digest('hex')
const index=()=>JSON.parse(fs.readFileSync(path.join(docs,'data.js'),'utf8').replace(/^window\.V9=/,''))
async function restore({id,payload},dest=docs) {
  if(!require('./cases.cjs').ids.includes(id))throw Error('Invalid seed')
  const name='replay-'+id+'.js',file=path.join(dest,name)
  const matches=b=>b.length===payload.bytes&&hash(b)===payload.sha256
  if(fs.existsSync(file)){
    if(matches(fs.readFileSync(file)))return
    throw Error('Different local replay, move it before restoring: '+file)
  }
  let bytes
  try{
    bytes=execFileSync('git',['show','origin/gh-pages:v9/'+name],
      {cwd:__dirname,stdio:['ignore','pipe','ignore'],maxBuffer:payload.bytes+1024})
  }catch{} // A strategy-only clone may not have the Pages branch.
  if(!bytes||!matches(bytes)){
    const res=await fetch('https://jonathanttt.github.io/screeps/v9/'+name,{signal:AbortSignal.timeout(60000)})
    if(!res.ok)throw Error(name+' HTTP '+res.status)
    bytes=Buffer.from(await res.arrayBuffer())
  }
  if(!matches(bytes))throw Error(name+' checksum mismatch')
  fs.writeFileSync(file,bytes,{flag:'wx'})
  console.log('Verified',name)
}
if(require.main===module) (async()=>{
  for(const run of index().runs)await restore(run)
  console.log('Open docs/v9/index.html')
})().catch(e=>{console.error(e.message);process.exitCode=1})
module.exports={restore,index,hash,docs}
