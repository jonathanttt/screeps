'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {detector,again}=require('../engine/resume.cjs')
test('wake recovery excludes normal timeouts, bad strategies and completed or live runs',()=>{
  let now=0
  const d=detector(()=>now)
  now=10000
  assert.equal(d.code(Error('Engine stalled')),1)
  now+=6*3600000
  d.pulse()
  assert.equal(d.code(Error('unknown role')),1)
  assert.equal(d.code(Error('Script execution timed out ungracefully')),75)
  assert.equal(d.code(Error('Engine stalled')),75)
  assert(!again(1,0,__filename+'.missing'))
  assert(!again(75,0,__filename))
  const fs=require('node:fs'),path=require('node:path')
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'screeps-retry-'))
  const f=path.join(dir,'job.json.gz')
  try{
    fs.writeFileSync(f+'.lock','live')
    assert(!again(75,0,f))
  }finally{fs.rmSync(f+'.lock',{force:true});fs.rmdirSync(dir)}
  assert(again(75,0,__filename+'.missing'))
  assert(!again(75,1,__filename+'.missing'))
  now+=16000
  assert.equal(d.code(Error('Engine stalled')),1)
})
