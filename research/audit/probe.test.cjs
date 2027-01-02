'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {probe,programs,baseline,bridge}=require('./probe.cjs')
const {Shift,Last,Pier}=programs()
test('C6 triggers on the fourth retirement even though the first three are not urgent',()=>{
 const x=probe(baseline)
 assert.deepEqual([x.result,x.lead,x.spacing,x.dueIn],['u',53,35,0])
 assert.equal(probe(baseline,'reserve',{ttls:[60,96,129,159]}).result,'idle')
})
for(const k of ['u16scale','he_u16scale']){
 test(k+' normal budgets skip deadlines in the packed code',()=>{
   for(const m of [Last,Shift,Pier])for(const mode of ['reserve','economy','expand']){
     const x=probe(m[k],mode,{shift:m.shift})
     assert.equal(x.legacyCalled,false)
     assert.equal(x.result,'idle')
   }
   assert(probe(Last[k],'sprint').legacyCalled)
 })
 test(k+' original logic can be reached with one dispatch change, without overriding priority jobs',()=>{
   const src=bridge(Shift[k])
   assert.equal(probe(src,'reserve',{shift:Shift.shift}).dueIn,0)
   assert.equal(probe(src,'reserve',{shift:Shift.shift}).result,'u')
   assert.equal(probe(src,'reserve',{shift:Shift.shift,critical:true}).result,'m')
   assert.equal(probe(src,'reserve',{shift:Shift.shift,ttls:[60,96,129,159]}).result,'idle')
   assert(probe(src,'reserve',{shift:Shift.shift,ttls:[20,21,22,23]}).shift)
 })
}
