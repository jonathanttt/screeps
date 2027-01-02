'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {ordersPaid,missions,windowAt}=require('./signal-report.cjs')
function example(){
 return {
   players:[{version:'test'},{version:'a'},{version:'b'},{version:'c'}],rooms:['R','Q'],
   pursuit:{orders:[{tick:580,press:true,target:'R',cost:200},{tick:601,press:true,target:'Q',cost:200}],
     press:{spent:600},damage:80},
   frames:Array.from({length:30},(_,i)=>({scores:[{}, {rooms:{R:i*5}}, {}, {}]})),
   beacon:{sent:3,closed:1,seen:2,unknown:10,missions:[
     {tick:580,old:'Q',target:'R',predicted:1,carrier:true,damage:[0,30,0,40],first:690},
     {tick:601,old:'Q',target:'Q',predicted:-1,carrier:false,damage:[0,0,0,0],first:null}
   ]}
 }
}
test('use engine births for cost and distinguish predicted victim, final winner and unassigned damage',()=>{
 const d=example(),a=missions({seat:0},d,3)
 assert.deepEqual(ordersPaid(d),{orders:2,paid:400,intended:600,unconfirmed:1})
 assert.equal(a.judged,1)
 assert.equal(a.correct,0)
 assert.equal(a.redirects[0].hit,30)
 assert.equal(a.redirects[0].top,40)
 assert.deepEqual(a.redirects[0].window,{before:50,after:50})
 assert.equal(a.rivalDamage,40)
 assert.equal(a.hitGuess,1)
 assert.equal(a.tracked,70)
})
test('do not fill missing windows or accept unverified mission accounting',()=>{
 const d=example(),a=d.beacon.missions[0]
 assert.equal(windowAt(d,{...a,tick:500}),null)
 assert.equal(windowAt(d,{...a,tick:1001}),null)
 for(const edit of [x=>x.pursuit.damage--,x=>x.beacon.missions.pop(),x=>x.beacon.missions[0].carrier=false,
   x=>x.pursuit.orders[0].tick++,x=>x.pursuit.press.spent=200]){
   const x=example()
   edit(x)
   assert.throws(()=>missions({seat:0},x,3))
 }
})
