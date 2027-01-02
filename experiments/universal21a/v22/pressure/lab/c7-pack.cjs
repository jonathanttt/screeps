'use strict'
// Offline packaging only. Never read or write a game account or Steam folder.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {release}=require('./c7.cjs')
const {compile,hash}=require('./base.cjs')
function verify(candidate,read){
  const {modules,version}=candidate,base=compile()
  const load=(v,m,scenario,route)=>{
    const r=read(v+'-'+scenario)
    assert.equal(r.version,v)
    assert.equal(r.code,hash(JSON.stringify(m)))
    assert.equal(r.route,route)
    assert.equal(r.scenario,scenario)
    assert.equal(r.limit,1800)
    const last=r.frames.at(-1)
    assert.equal(last.tick,r.limit)
    assert.equal(last.spawn,r.orders.reduce((x,o)=>x+o[3],0))
    assert.equal(last.pilot,r.orders.filter(o=>o[4]).reduce((x,o)=>x+o[3],0))
    const branch=route==='E53N16'?'south':'west'
    assert.equal(last.afterSpawn,last.local+last.north+last[branch]-last.spawn)
    assert(last.north>0&&last.upgrades>0&&last.local>0)
    return {engine:r.engine,first:r.first,last}
  }
  const cold=load(version,modules,'cold','E53N16')
  const contact=load(version,modules,'contact','E52N17')
  const old=load(base.manifest.version,base.modules,'cold','E53N16')
  assert.equal(old.engine,cold.engine)
  assert.equal(contact.engine,cold.engine)
  assert(cold.last.pilot>0&&cold.last.south>cold.last.pilot&&cold.first.repaid)
  assert(cold.last.afterSpawn>old.last.afterSpawn)
  assert(contact.first.second<750&&contact.first.stop>=750&&contact.first.stop<=752)
  return {version,old,cold,contact}
}
function pack(){
  const c=release(),root=path.join(__dirname,'scratch')
  const data=verify(c,n=>JSON.parse(fs.readFileSync(path.join(root,'outpost',n+'.json'),'utf8')))
  const dir=path.join(root,c.version)
  fs.mkdirSync(dir,{recursive:true})
  const write=(name,text)=>{
    const f=path.join(dir,name)
    if(!fs.existsSync(f))fs.writeFileSync(f,text,{flag:'wx'})
    assert.equal(hash(fs.readFileSync(f)),hash(text))
  }
  const manifest={...data,home:'E53N17',shard:'shard3',files:{}}
  for(const [k,s] of Object.entries(c.modules)){
    write(k+'.js',s)
    manifest.files[k]=hash(s)
  }
  write('build.json',JSON.stringify(manifest,null,2)+'\n')
  console.log(dir,JSON.stringify(data))
}
if(require.main===module)pack()
module.exports={verify}
