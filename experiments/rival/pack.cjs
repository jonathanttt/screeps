'use strict'
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict')
process.chdir(__dirname)
const {prepare}=require('./adapter.cjs')
const hash=data=>crypto.createHash('sha256').update(data).digest('hex')
const roles={s:'scout',m:'miner',c:'carrier',u:'upgrader',w:'pioneer',rm:'remoteMiner',rc:'remoteCarrier'}
function validate(r){
  const duel=r.kind==='competition'
  const {world,players:plans,modules}=prepare(r.seed,duel)
  assert.equal(hash(modules[0].adaptive),r.strategyHash)
  assert.equal(modules[0].adaptive,modules[1].adaptive)
  for (const k of ['terrain','controllers','coords','exits']) assert.deepEqual(r[k],world[k])
  const end=r.frames.at(-1)
  assert.equal(r.frames[0].tick,1)
  assert(end.tick===5500||r.players.every(p=>p.milestones.rcl3))
  for(const [i,p] of r.players.entries()){
    const m=p.milestones
    assert.deepEqual(p.spawn,plans[i].spawn)
    assert.deepEqual(end.scores[i],p.stats)
    assert.equal(p.bodies.reduce((n,b)=>n+b[2],0),p.stats.spent)
    assert.equal(p.bodies.filter(b=>b[0].startsWith('s-')&&b[2]===50).length,1)
    assert(m.cross && m.scout>=m.cross)
    if(duel){
      assert(!m.enemy && m.firstHarvest>m.scout && m.firstReturn>m.firstHarvest)
      assert.equal(p.stats.mine0+p.stats.mine1,p.stats.remoteHarvest)
      assert(p.stats.returned>0 && p.stats.returned<=p.stats.remoteHarvest)
      assert(!p.bodies.some(b=>b[0].startsWith('r') && b[3]<m.scout))
    } else {
      assert(m.enemy===m.scout && p.intel.owner===r.players[1-i].name)
      assert(!p.bodies.some(b=>b[0].startsWith('r')))
      assert.equal(p.stats.remoteHarvest,0)
    }
    for(const level of [2,3]) if(m['rcl'+level])
      assert.equal(r.frames.find(f=>f.scores[i].rcl>=level).tick,m['rcl'+level])
    p.roles=p.bodies.map(([name])=>roles[name.match(/^[a-z]+/)[0]])
    assert(p.roles.every(Boolean))
  }
  if(duel)assert(r.contest.some(c=>c.ticks>0&&c.first>0),'No simultaneous extraction')
  // Match each sampled worker to its exact per-tick recording, including
  // ownership when both users have workers of the same name.
  for (const [j,tracks] of r.tracks.entries()){
    assert.equal(tracks.length,r.trackPlayers[j].length)
    assert.equal(tracks.length,r.trackNames[j].length)
    for(const f of r.frames){
      const ids=[]
      for(const [k,t] of tracks.entries()){
        const pos=(f.tick-t[0])*2+1
        if(pos<1||pos>=t.length)continue
        ids.push([r.trackPlayers[j][k],r.trackNames[j][k],t[pos],t[pos+1]].join(':'))
      }
      assert.deepEqual(ids.sort(),f.rooms[j].dots.map(([n,x,y,,i])=>[i,n,x,y].join(':')).sort())
    }
  }
  const {site,pair,remoteSources,fleet,pioneer,upgraders}=plans[0]
  r.plan={site,pair,remoteSources,fleet,pioneer,upgraders}
  r.sample=25
  console.log(r.kind,r.seed,end.tick,r.players.map(p=>[p.name,p.milestones,p.stats]),r.contest)
  return r
}
const runs=['development','competition'].map(k=>validate(JSON.parse(fs.readFileSync('../results/rival/'+k+'.json','utf8'))))
fs.mkdirSync('../../docs/rival',{recursive:true})
const out='../../docs/rival/data.js'
fs.writeFileSync(out,'window.RIVAL='+JSON.stringify({runs})+';\n')
console.log('Verified',fs.statSync(out).size,'bytes')
