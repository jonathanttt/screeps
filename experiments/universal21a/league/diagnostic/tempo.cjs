'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
function sub(src,key,value){
  assert.equal(src.split(key).length,2,key)
  return src.replace(key,()=>value)
}
function patch(guard){
  const m={...guard,tempo:fs.readFileSync(require.resolve('./tempo-policy.js'),'utf8').replaceAll('\r\n','\n')}
  assert(!guard.tempo)
  m.dx=sub(m.dx,'feed&&level<500','require("tempo").active(r,state.hold)')
  m.dx=sub(m.dx,'Math.max(100,j?.reserve||0)','Math.max(200,j?.reserve||0)')
  m.dx=sub(m.dx,'Only release a load for the first four Extensions.', 'Fund field capacity during the opening shield.')
  for(const k of ['infra','he_infra']){
    m[k]=sub(m[k],'const wantTower = ','const wantTower = !require("tempo").defer(room,state.hold) && ')
    // A live tower site still has first call in the unchanged target picker.
  }
  for(const k of ['tempo','dx','infra','he_infra'])new Function('module','require',m[k])
  return m
}
function lock(){
  const jobs=require('./pursuit.cjs').plan('Tempo')
  const base=require('./pursuit-Guard-lock.json')
  for(const j of jobs)require('./greed-report.cjs').paired(base.find(k=>k.index===j.index),j)
  require('./pool.cjs').saveOnce('pursuit-Tempo-lock.json',jobs)
  return jobs.map(j=>j.index)
}
function tasks(indices){
  const {file}=require('./pursuit.cjs')
  const jobs=require('./pursuit-Tempo-lock.json')
  assert(indices.length&&new Set(indices).size===indices.length)
  return indices.map(i=>{
    const j=jobs.find(j=>j.index===i)
    assert(j)
    return {key:j.id,script:'pursuit.cjs',args:['run',i,'Tempo'],done:file(j.id)}
  })
}
function inspect(job){
  const {collect}=require('./return-screen.cjs')
  const {file}=require('./pursuit.cjs'),{read}=require('../engine/score.cjs')
  const base=require('./pursuit-Guard-lock.json').find(k=>k.index===job.index)
  require('./greed-report.cjs').paired(base,job)
  function one(j){
    const game=collect(j),raw=read(file(j.id))
    const at=test=>raw.frames.find(f=>test(f.ledger[j.seat]))?.tick??null
    const bids=raw.pursuit.orders.filter(o=>o.role==='intercept'&&o.cost>=700)
    const f=game.stages.at(-1)
    return {...f,tower:at(l=>l.towerValue>0),ext4:at(l=>l.extensionValue>=12000),ext8:at(l=>l.extensionValue>=24000),
      endTowers:raw.frames.at(-1).ledger[j.seat].towerValue/5000,firstLarge:bids[0]?.tick??null,large:bids.length,rival:game.result.opponent,margin:100*game.result.score/(f.score-game.result.score)}
  }
  return {index:job.index,home:job.home,seed:job.seed,guard:one(base),tempo:one(job)}
}
module.exports={patch,lock,tasks,inspect}
if(require.main===module){
  const [cmd,offset,...indices]=process.argv.slice(2)
  if(cmd==='lock')console.log(lock())
  else if(cmd==='queue')require('./fork-queue.cjs').queue(tasks(indices.map(Number)),1,+offset).catch(e=>{console.error(e);process.exitCode=1})
  else if(cmd==='report'){
    const jobs=require('./pursuit-Tempo-lock.json').filter(j=>require('./guard-report.cjs').hardSeats().includes(j.index))
    const rows=jobs.filter(j=>fs.existsSync(require('./pursuit.cjs').file(j.id))).map(inspect)
    if(rows.length===4)fs.writeFileSync(path.join(__dirname,'tempo-results.json'),JSON.stringify(rows)+'\n')
    console.log(rows)
  }
}
