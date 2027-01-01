'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {base,hash}=require('./fork-collect.cjs')
const arms=['Original','Muster','Repeat','Again']
const output=key=>path.join(base,'muster-'+key+'.json')
const read=k=>fs.readFileSync(require.resolve('./'+k),'utf8').replaceAll('\r\n','\n')
function patch(old){
  const m={...old,muster:read('muster-policy.js')}
  const marker=' for(const c of units)settle(c,state)'
  for(const k of ['u18remote','he_u18remote']){
    assert.equal(m[k].split(marker).length,2)
    m[k]=m[k].replace(marker,marker+`
 require('muster')(units,WORK,Memory.muster,c=>{
   if(c.room.name!==home)homeward(c,sp)
   else if(c.store[E])unload(c,sp,locals)
   else if(c.pos.isNearTo(sp)||isEdge(c.pos))walk(c,sp.room.controller.pos,3)
 })`)
  }
  return m
}
function classify(m,objects,user){
  return objects.flatMap(c=>{
    if(c.type!=='creep'||c.user!==user||c.spawning||c.body.some(b=>b.type==='work'&&b.hits>0))return []
    const meta=m.creeps[c.name]
    if(!meta?.remote||!meta.v13e||meta.role!=='rm')return []
    const d=m.v13eStatus.remote.fleetD.find(l=>l.id===meta.line)
    return [{room:meta.target,line:meta.line,carrier:d?.capacity||0,counted:!!(d?.miners&&d.work===0)}]
  })
}
function plan(){
  const fingerprint=hash(['muster-policy.js','muster-plan.cjs','muster-run.cjs','control-meter.cjs','fork-run.cjs','same-world.cjs'].map(read).join('\n'))
  const touched=[]
  for(const {tag,slot,tick,digest,seed,rotation,seat,keys} of require('./fork-plan.cjs').cases()){
    const raw=fs.readFileSync(path.join(base,tag,slot+'.json'))
    assert.equal(hash(raw),digest)
    const data=name=>JSON.parse(raw).collections.find(d=>d.name===name).data
    const m=JSON.parse(data('env')[0].data[keys[seat]])
    const initial=classify(m,data('rooms.objects'),keys[seat].split(':')[1])
    if(!initial.length)continue
    touched.push({tag,slot,tick,digest,seed,rotation,seat,initial,fingerprint,horizon:750})
  }
  return touched.flatMap((a,i)=>arms.map((_,k)=>{
    const arm=arms[(i+k)%arms.length]
    return {...a,arm,key:[a.tag,a.slot,arm].join('-')}
  }))
}
function tasks(){
  const jobs=plan()
  assert(jobs.length)
  require('./pool.cjs').saveOnce('muster-lock.json',jobs)
  return jobs.map(({key})=>({key:'muster-'+key,script:'muster-run.cjs',args:[key],done:output(key)}))
}
if(require.main===module)require('./fork-queue.cjs').queue(tasks(),+process.argv[2]).catch(e=>{console.error(e);process.exitCode=1})
module.exports={plan,arms,patch,output,classify,tasks}
