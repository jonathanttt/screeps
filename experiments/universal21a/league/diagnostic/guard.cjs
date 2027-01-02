'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {hash}=require('./fork-collect.cjs')
const points=[8000,14000,20000]
const root=path.join(__dirname,'scratch','guard')
function patch(clear){
  const modules=require('./escort.cjs').apply(clear,'Medic')
  const key=" if(sp.spawnCreep(body,name,{memory})!==OK)return"
  assert.equal(modules.block.split(key).length,2)
  // Tag a changed order only on the creep itself. If the Spawn accepts a
  // different intent later in the tick this tag never counts as a purchase.
  modules.block=modules.block.replace(key,` if(next&&(next.danger||next.retaliate)&&sp.room.energyCapacityAvailable>=600&&
    sp.room.energyCapacityAvailable<700)memory.guard600=true
`+key)
  new Function('module','require',modules.block)
  return modules
}
function checkpoints(job,modules,base=root){
  const {seed,index,seat,rotation}=job,code=hash(JSON.stringify(modules))
  const dest=path.join(base,'seat'+index)
  fs.mkdirSync(dest,{recursive:true})
  return async({tick,env,work,keys})=>{
    if(!points.includes(tick))return
    const field='boundary-0.json'
    assert.equal(await env.hget('TRIAD_BOUNDARY_v1',field),field)
    const file=path.join(dest,tick+'.json')
    fs.copyFileSync(path.join(work,field),file)
    const data=fs.readFileSync(file)
    const meta={index,seed,seat,rotation,tick,code,keys,digest:hash(data),engine:require('@screeps/engine/package.json').version}
    fs.writeFileSync(path.join(dest,tick+'.meta.json'),JSON.stringify(meta))
  }
}
module.exports={patch,points,root,checkpoints}
