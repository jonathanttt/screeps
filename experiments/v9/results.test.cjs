'use strict'
// Check the exact bytes the browser consumes without executing downloaded JS.
const {test}=require('node:test')
const fs=require('node:fs'),path=require('node:path')
const {gunzipSync}=require('node:zlib')
const assert=require('node:assert/strict')
const {index,hash,docs}=require('./restore.cjs')
const {validate,csv}=require('./pack.cjs')
const {prepare}=require('./grid.cjs')
const {runs}=index(),{ids}=require('./cases.cjs')
const preview=process.env.V9_PREVIEW==='1'

test('published scoreboard matches the seed manifest and CSV',()=>{
  const actual=runs.map(r=>r.id)
  assert.deepEqual(actual,preview?ids.filter(id=>actual.includes(id)):ids)
  for(const run of runs.filter(r=>r.mode==='center')){
    const other=runs.find(r=>r.mode==='open'&&r.seed===run.seed)
    if(!other){assert(preview);continue}
    for(const [i,p] of run.players.entries()){
      assert.deepEqual(p.spawn,other.players[i].spawn)
      assert.deepEqual(p.options,other.players[i].options)
      const {plan:a,...base}=run.moduleHashes[i]
      const {plan:b,...free}=other.moduleHashes[i]
      assert.deepEqual(base,free)
      assert.notEqual(a,b)
    }
  }
  assert.equal(csv(runs),fs.readFileSync(path.join(docs,'results.csv'),'utf8'))
})
for(const summary of runs)test('official replay '+summary.id,()=>{
  const code=fs.readFileSync(path.join(docs,'replay-'+summary.id+'.js'))
  assert.equal(code.length,summary.payload.bytes)
  assert.equal(hash(code),summary.payload.sha256)
  const base64=code.toString().match(/atob\("([A-Za-z0-9+/=]+)"\)/)[1]
  const run=JSON.parse(gunzipSync(Buffer.from(base64,'base64')).toString())
  validate(run,summary.id,preview)
  const {terrain,exits,coords,controllers,frames,...score}=run
  const {payload,...expected}=summary
  assert.deepEqual(score,expected)
  const {world,modules,players}=prepare(run.seed,run.mode)
  assert.deepEqual({terrain,exits,coords,controllers,seed:run.seed,rooms:run.rooms,spawns:run.players.map(p=>p.spawn)},world)
  assert.deepEqual(run.moduleHashes,modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,hash(v)]))))
  assert.equal(frames[0].tick,1)
  const offsets=[0,0,200,45200,180200,585200,1800200]
  for(const [i,p] of run.players.entries()){
    assert.equal(p.target,players[i].target)
    assert.deepEqual(p.options,players[i].options)
    for(const t of Object.values(p.milestones))assert(frames.some(f=>f.tick===t))
    for(let rank=2;rank<=5;rank++)
      assert.equal(p.milestones['rcl'+rank],frames.find(f=>f.scores[i].rcl>=rank)?.tick)
    assert.equal(p.milestones.reserved,frames.find(f=>f.rooms[p.target].holder===i)?.tick)
    assert.equal(p.milestones.firstRoad,frames.find(f=>f.scores[i].roads>0)?.tick)
    assert.equal(p.milestones.firstHarvest,frames.find(f=>f.scores[i].remoteHarvest>0)?.tick)
    assert.equal(p.milestones.firstReturn,frames.find(f=>f.scores[i].returned>0)?.tick)
  }
  if(!preview)assert.equal(run.end,Math.max(...run.players.map(p=>p.milestones.rcl5||run.limit)))
  if(run.players[0].target!==run.players[1].target)assert(run.contest.every(c=>!c.first&&!c.ticks))
  for(const c of run.contest)if(c.ticks)assert(frames.some(f=>f.tick===c.first)&&c.ticks<=run.end)
  for(const [n,f] of frames.entries()){
    if(n)assert(f.tick-frames[n-1].tick<=50)
    for(const [i,s] of f.scores.entries()){
      assert.equal(s.upgrades,offsets[s.rcl]+s.progress)
      assert.equal(s.alive,f.rooms.reduce((t,r)=>t+r.dots.filter(c=>c[4]===i).length,0))
      const structures=f.rooms[run.players[i].room].structures
      assert.equal(s.roads,structures.filter(c=>c[2]==='road').length)
      assert.equal(s.extensions,structures.filter(c=>c[2]==='extension').length)
      for(const key of ['upgrades','remoteHarvest','harvested','returned','reserveEvents','reserveTicks','spent'])
        if(n)assert(s[key]>=frames[n-1].scores[i][key])
    }
    for(const [j,r] of f.rooms.entries()){
      if(r.holder>=0)assert.equal(run.players[r.holder].target,j)
      for(const [x,y,u,v,i] of r.trails){
        assert.equal(Math.max(Math.abs(x-u),Math.abs(y-v)),1)
        assert(i===0||i===1)
      }
      for(const [,x,y] of r.dots)assert.equal(terrain[j][50*y+x]==='1',false)
    }
  }
})
