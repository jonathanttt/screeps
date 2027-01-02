'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {patch}=require('./spawn-slot.cjs')
test('same save and observed order agree at the conflict tick',()=>{
 const first=require('./medic-trace.json'),cover=require('./medic-Cover.json'),raid=require('./medic-Raid.json')
 const point=r=>r.events.find(q=>q.t===183)
 for(const q of [cover,raid]){
   assert.equal(q.digest,first.digest)
   assert(q.events.every(e=>e.accepted.length<=1))
   for(const e of q.events)if(e.accepted.length)assert.equal(e.accepted[0].cost,e.created[0].cost)
 }
 assert.equal(point(first).accepted.length,2)
 assert.equal(point(first).created[0].cost,700)
 assert.equal(point(cover).created[0].cost,700)
 assert.equal(cover.events.find(q=>q.created.some(c=>c.raid&&c.medic)).t,202)
 assert.equal(point(raid).created[0].cost,500)
 assert.equal(point(raid).created[0].raid,true)
})
test('keep existing units running while reserving the single spawn only on success',()=>{
 const marker='if(sp.spawnCreep(body,name,{memory})!==OK)return'
 const base={iCampaign:" require('press').run(sp,own,s,before)\n require('block')(sp,homes,places,s,own)",press:marker,block:marker}
 for(const mode of ['Cover','Raid']){
   const m=patch(base,mode)
   const k=mode==='Raid'?'block':'press'
   assert(m[k].startsWith('if(Memory.v13e?.lastSpawn===now)return'))
   assert.equal(m.iCampaign.indexOf("'press'")>m.iCampaign.indexOf("'block'"),mode==='Cover')
 }
 assert.equal(base.press,marker)
})
