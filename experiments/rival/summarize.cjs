'use strict'
// Compare the new control with the existing replay. Nothing under docs/ is written.
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const {prepare}=require('./adapter.cjs')
process.chdir(__dirname)
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n')
const hash=s=>crypto.createHash('sha256').update(s).digest('hex')
const replay=read('../../docs/rival/data.js').trim()
assert(replay.startsWith('window.RIVAL='))
const competition=JSON.parse(replay.slice('window.RIVAL='.length).replace(/;$/,'')).runs.find(r=>r.kind==='competition')
const control=JSON.parse(read('../results/rival/control.json'))
assert.equal(control.kind,'control')
assert.equal(control.seed,71339)
assert.equal(competition.plan.remoteSources,2)
const {world,players:plans,modules}=prepare(control.seed,true)
for(const key of ['seed','rooms','terrain','controllers','coords','exits','engine','processor']){
  assert.deepEqual(competition[key],control[key])
  if(key in world)assert.deepEqual(world[key],control[key])
}
assert.equal(competition.strategyHash,hash(modules[0].adaptive.replace(/\r\n/g,'\n')))
assert.equal(control.strategyHash,hash(modules[0].adaptive))
const checkpoint=2000
function metrics(run,i){
  const p=run.players[i]
  const score=run.frames.find(f=>f.tick===checkpoint).scores[i]
  assert.equal(score.tick,checkpoint)
  assert.equal(score.rcl,2)
  assert.equal(score.upgrades,score.progress+200)
  assert.equal(run.frames.find(f=>f.scores[i].rcl>=3)?.tick,p.milestones.rcl3)
  return {cross:p.milestones.cross,scout:p.milestones.scout,rcl2:p.milestones.rcl2,rcl3:p.milestones.rcl3??null,
    upgrades:score.upgrades,homeHarvest:score.harvested-score.remoteHarvest,remoteHarvest:score.remoteHarvest,
    returned:score.returned,spent:score.spent,alive:score.alive}
}
const players=control.players.map((p,i)=>{
  const opponent=competition.players[i],plan=plans[i]
  for(const k of ['name','room','spawn','controller','steps','costs'])assert.deepEqual(p[k],opponent[k])
  assert.deepEqual(plan.spawn,p.spawn)
  for(const [k,v] of Object.entries(competition.plan))assert.equal(plan[k],v)
  // Verify that only remoteSources differs in the executed control modules.
  const expected={...modules[i],plan:'module.exports='+JSON.stringify({...plan,remoteSources:0})}
  for(const [k,v] of Object.entries(expected))assert.equal(hash(v),control.moduleHashes[i][k])
  const scouts=p.bodies.filter(([n])=>n.startsWith('s-'))
  assert.equal(scouts.length,1)
  assert.equal(scouts[0][2],50)
  assert.equal(p.intel.room,'W1N2')
  assert.equal(p.intel.owner,null)
  assert(!p.bodies.some(([n])=>n.startsWith('r')))
  assert.equal(p.stats.remoteHarvest,0)
  assert.equal(p.stats.returned,0)
  assert(opponent.stats.returned>0)
  const a=metrics(competition,i),b=metrics(control,i)
  return {name:p.name,home:control.rooms[p.room],spawn:p.spawn,competition:a,control:b,
    competitionMinusControlUpgrades:a.upgrades-b.upgrades,
    ticksSavedByCompetition:a.rcl3&&b.rcl3?b.rcl3-a.rcl3:null}
})
const files=['../v8/adaptive.js','../v8/world.cjs','adapter.cjs','scout.js','bench.cjs','summarize.cjs']
const summary={
  seed:control.seed,engine:control.engine,processor:control.processor,checkpoint,
  tickLimit:5500,endTick:{competition:competition.frames.at(-1).tick,control:control.frames.at(-1).tick},
  plan:{...competition.plan,remoteSources:{competition:2,control:0}},players,
  sha256:{filesLF:Object.fromEntries(files.map(f=>[f,hash(read(f))])),
    adaptiveLF:competition.strategyHash,world:hash(JSON.stringify(world)),
    competitionRun:hash(JSON.stringify(competition)),controlRun:hash(JSON.stringify(control))}
}
fs.writeFileSync('control.json',JSON.stringify(summary,null,2)+'\n')
console.log(JSON.stringify(summary.players,null,2))
