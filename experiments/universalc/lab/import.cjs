'use strict'
// Optional regeneration from public room history. The benchmark runs offline.
const fs = require('fs'), assert = require('assert/strict')
const t = 85004581
function merge(o,patch){
  for(const [k,v] of Object.entries(patch)){
    assert(!['__proto__','constructor','prototype'].includes(k))
    if(v===null)delete o[k]
    else if(typeof v==='object')merge(o[k]??=Array.isArray(v)?[]:{},v)
    else o[k]=v
  }
}
async function read(room) {
  const raw = process.argv[2] && room==='E53N17' ? JSON.parse(fs.readFileSync(process.argv[2])) :
    await fetch('https://screeps.com/room-history/shard3/'+room+'/85004500.json').then(r=>{assert(r.ok,r.statusText);return r.json()})
  assert.equal(raw.room,room)
  const scene={}
  for(let i=raw.base;i<=t;i++)merge(scene,raw.ticks[i])
  return Object.values(scene)
}
async function run(){
  const home=await read('E53N17'),north=await read('E53N18')
  const me=home.find(o=>o.type==='controller').user
  const data={t,objects:[]}
  for(const o of [...home,...north]){
    const {room,type,x,y}=o
    if(!['creep','source','spawn','extension','road','controller'].includes(type))continue
    const item={room,type,x,y}
    if(type==='creep'){
      assert(o.user===me||o.user==='2')
      const enemy=o.user==='2'
      assert(o.body.every(p=>p.hits===100&&!p.boost))
      const {body,ageTime,name,fatigue,store}=o
      Object.assign(item,{enemy,parts:body.map(p=>p.type),ttl:ageTime-t,name,fatigue,energy:store.energy||0})
    }
    if(type==='extension'||type==='spawn')item.energy=o.store.energy||0
    if(type==='controller')Object.assign(item,{level:o.level,progress:o.progress,available:o.safeModeAvailable})
    if(type==='source')Object.assign(item,{energy:o.energy,capacity:o.energyCapacity,regen:o.nextRegenerationTime-t})
    if(type==='road')Object.assign(item,{hits:o.hits,hitsMax:o.hitsMax,decay:o.nextDecayTime-t})
    data.objects.push(item)
  }
  assert.equal(data.objects.filter(x=>x.type==='creep').length,20)
  fs.writeFileSync(__dirname+'/raid.json',JSON.stringify(data,null,2)+'\n')
}
run().catch(e=>{console.error(e);process.exitCode=1})
