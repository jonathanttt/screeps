'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const {match,hash}=require('../four/map.cjs')
const draw=require('./draw.json')
function race(seed,rotation,candidates){
  const r=match(seed,rotation,['E','B','C','Counter+'])
  const {roles}=r.league
  const versions=[...candidates.map(c=>c.name),'E'],normalized=[]
  const template=r.modules[r.candidate],p=structuredClone(r.players[r.candidate])
  const src=r.world.rooms[p.room]
  const bind=(m,to)=>Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(src,to)]))
  for(const [index,seat] of roles.entries()){
    const {room,spawn}=r.players[seat]
    const home=r.world.rooms[room]
    const c=candidates[index]
    const m=c?require('./tech.cjs').apply(require('./pressure.cjs').apply({...template},c),c):template
    for(const s of Object.values(m)){
      assert.equal(typeof s,'string')
      for(const name of s.match(/[WE]\d+[NS]\d+/g)||[])assert.equal(name,src)
    }
    r.modules[seat]=bind(m,home)
    normalized.push(hash(bind(m,'*')))
    r.players[seat]={...structuredClone(p),room,spawn,version:versions[index],hash:hash(r.modules[seat])}
  }
  assert.equal(normalized[3],r.league.normalized[0])
  assert.equal(new Set(normalized).size,4)
  r.league={...r.league,versions,normalized}
  r.remoteHash=r.players[r.candidate].hash
  return r
}
function plan(gen,candidates){
  const seed=draw.seeds[gen],rows=[],ticks=draw.steps
  for(const rotation of [0,1,2,3]){
    const {world,league:{roles,versions,normalized}}=race(seed,rotation,candidates)
    const terrain=crypto.createHash('sha256').update(JSON.stringify(world.terrain)).digest('hex')
    const id=['Evolve'+gen,seed,rotation,ticks].join('-')
    if(rotation)assert.deepEqual(normalized,rows[0].normalized)
    rows.push({id,seed,rotation,versions,normalized,ticks,terrain,roles})
  }
  return rows
}
function main(){
  const [gen,leg,port]=process.argv.slice(2).map(Number)
  const {candidates,jobs}=require('./generation'+gen+'.json'),job=jobs[leg]
  const r=race(job.seed,leg,candidates)
  assert.deepEqual(r.league.normalized,job.normalized)
  const variant='Evolve'+gen
  r.league.variant=variant
  process.argv.splice(2,process.argv.length-2,leg,job.ticks,port,job.seed,variant)
  const observe=require('../engine/run.cjs').observe(r.league)
  require('../../v22/engine.cjs').startMatch({dir:__dirname,codeCache:true,match:()=>r,observe})
}
module.exports={plan,race}
if(require.main===module)main()
