'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {examine}=require('./wing-review.cjs')
test('wing observations count only non-primary contacts and do not wrap map edges',()=>{
 const rooms=Array.from({length:16},(_,i)=>'room'+i)
 const f={switchI:{league:[{wing:{primary:'room2',delta:{room2:2400}}}]},
   creeps:[[0,2,1,1,'intercept'],[0,2,1,2,'intercept'],[0,4,2,1,'intercept'],
    [0,4,0,1,'rm'],[1,4,2,2,'intercept'],[0,2,0,1,'rc'],[1,2,2,2,'intercept']]}
 const check=()=>examine(f,0,3,rooms)
 assert.deepEqual(check(),{strong:true,armed:true,contact:true,near:false,alone:false})
 f.creeps.push([0,7,1,1,'rc'],[2,7,3,2,'intercept'])
 assert.equal(check().alone,true)
 f.creeps[0][1]=7
 assert.equal(check().alone,false)
 f.switchI.league[0].wing.delta.room2--
 assert.equal(check().contact,false)
})
