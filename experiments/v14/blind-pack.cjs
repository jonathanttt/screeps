'use strict'
// Write only the V14 payload; historical runs remain in the adjacent v13 directory.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const {sha,gitHash}=require('../v13/pack.cjs')
const {spec,blind,logfile,replay,validate,report,verify}=require('./blind-verify.cjs')
function pack(seed,dir){
  const chosen=blind.variants[0],raw=fs.readFileSync(logfile(seed,chosen))
  const r=replay(JSON.parse(raw))
  const meta=validate(r,seed,chosen)
  const bin=z.gzipSync(JSON.stringify(r),{level:7}),hash=gitHash(bin)
  const file=seed+'-v14-'+hash.slice(0,10)+'.bin'
  const dest=path.join(dir,file)
  if(fs.existsSync(dest))assert.equal(gitHash(fs.readFileSync(dest)),hash)
  else fs.writeFileSync(dest,bin,{flag:'wx'})
  return {...meta,hash,path:file,size:bin.length,sourceHash:sha(raw)}
}
function build(dir){
  assert(blind,'Freeze and run the blind set before publishing')
  fs.mkdirSync(dir,{recursive:true})
  const old=JSON.parse(fs.readFileSync(path.join(dir,'../v13/manifest.json')))
  const manifest={}
  for(const seed of [...spec.seeds,...blind.seeds]){
    const entry=pack(seed,dir)
    const g=manifest[seed]={}
    if(!entry.blind){
      const historical=old[seed].v13range
      assert.equal(historical.worldHash,entry.worldHash)
      g.v13range={...historical,blind:false,path:'../v13/'+historical.path}
    }
    g.v14=entry
  }
  for(const [name,list] of [['training',spec.seeds],['blind',blind.seeds]]){
    fs.writeFileSync(path.join(dir,name+'.csv'),report(manifest,list).csv)
    fs.copyFileSync(path.join(__dirname,name+'-seeds.json'),path.join(dir,name+'-seeds.json'))
  }
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest,null,2)+'\n')
  verify(dir,true)
}
if(require.main===module)build(path.resolve(process.argv[2]))
module.exports={build,pack}
