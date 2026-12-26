'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {load,simulate,summarize,policies,start,end}=require('./staffing.cjs')
const file=process.env.STAFFING_FILE||path.join(__dirname,'../v10/runs/both/results/41019-open.json')
const single={side:'test',jobs:[{key:'m0-0',role:'m',at:9000,core:true,duration:12,travel:11,cost:300,priority:1}]}
test('one miner: matched arrival covers the gap exactly',()=>{
  const matched=simulate(single,'matched')
  assert.equal(matched[1].at,9000+12+1500-12-11)
  assert.equal(summarize(single,'matched').idle,0)
  assert.equal(summarize(single,'matched').overlap,0)
  assert.equal(summarize(single,'after').longest,23)
  assert.equal(summarize(single,'early').overlap,52*summarize(single,'early').count)
})
test('reservation takes the spawn before a miner when the jobs would collide',()=>{
  const fixed={key:'v',role:'v',at:10495,duration:6,cost:650,core:false}
  const input={side:'test',jobs:[...single.jobs,fixed]}
  const seq=simulate(input,'matched')
  assert.equal(seq[1],fixed)
  assert.equal(seq[2].at,10501)
  assert.equal(summarize(input,'matched').longest,12)
})
test('41019 V10 validation when a local replay is present',{skip:!fs.existsSync(file)},()=>{
  const inputs=load(file)
  for(const input of inputs){
    const fixed=input.jobs.filter(j=>!j.core&&j.at<end)
    for(const policy of Object.keys(policies)){
      const seq=simulate(input,policy)
      assert.deepEqual(seq.filter(j=>!j.core),fixed)
      assert.deepEqual(seq.filter(j=>j.at<start),input.jobs.filter(j=>j.at<start))
      assert.ok(seq.every((j,i)=>j.at<end&&(!i||j.at>=seq[i-1].at+seq[i-1].duration)))
      const row=summarize(input,policy)
      assert.ok(row.sd>=0&&row.peak<=row.slots&&row.cost>0)
    }
  }
})
