'use strict'
// Re-read the original C paired runs only. No model or engine invocation.
// "Contact" = any active creeps in the same room, as measured by c/run.cjs.
// This cannot exclude observing an enemy structure, sign, or reservation.
// Switches count changes of non-null *room* (even across a null gap).
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const dir=path.resolve(__dirname,'../c/results')
const keys=['remoteHarvest','returned','delivered','upgrades','hitsTaken','switches','retreats']
const total=()=>Object.fromEntries(keys.map(k=>[k,0]))
const groups={B:total(),C:total()},before={B:total(),C:total()}
const rows=[],gaps=[]
let redirects=0,priorRedirects=0,priorStarts=0,switchedBeforeMeeting=0,priorChoice=0,pressureFree=0
for(const name of fs.readdirSync(dir).filter(n=>/^B-(506978|673934|717435)-[012]-12000\.json$/.test(n)).sort()){
  function read(v){
    const x=JSON.parse(fs.readFileSync(path.join(dir,v+name.slice(1)),'utf8'))
    const seat=x.players.findIndex(p=>p.version==='V21.A')
    const t=x.players[seat].milestones
    const pairs=x.pairs.filter(p=>p.a===seat||p.b===seat)
    const first=Math.min(...pairs.map(p=>p.first??Infinity))
    const frames=x.frames.filter(f=>f.tick<=4000)
    const scores=frames.at(-1).scores[seat]
    assert.equal(frames.at(-1).tick,4000)
    assert.equal(frames.at(-2).tick,3950)
    assert.equal(scores.hitsTaken,0)
    for(const k of keys){
      groups[v][k]+=scores[k]
      before[v][k]+=frames.at(-2).scores[seat][k]
    }
    return {seat,t,first,frames,scores,events:x.events.filter(e=>e.tick<=4000)}
  }
  const b=read('B'),c=read('C')
  assert.equal(b.seat,c.seat)
  const changed=c.frames.find((f,i)=>f.choice?.target!==b.frames[i].choice?.target)?.tick
  if(changed<Math.min(c.first,b.first))priorChoice++
  if(c.t.switch<=4000&&c.t.switch<c.first)switchedBeforeMeeting++
  const reroutes=c.events.filter(e=>e.reason==='redirect')
  for(const [i,e] of reroutes.entries()){
    redirects++
    if(i)gaps.push(e.tick-reroutes[i-1].tick)
    if(e.tick<c.first){
      priorRedirects++
      priorStarts+=e.retreat?.started||0
    }
    const f=c.frames.findLast(f=>f.tick<e.tick)
    if(f.choice.options.every(o=>!o.work&&!o.pressure))pressureFree++
  }
  const starts=c.events.filter(e=>e.retreat?.started)
  assert(starts.every(e=>e.reason==='redirect'&&e.retreat.reason==='switch'))
  assert.equal(starts.reduce((n,e)=>n+e.retreat.started,0),c.scores.retreats)
  const pair=fn=>[b,c].map(x=>fn(x)<=4000?fn(x):'-').join('/')
  rows.push({pair:name.slice(2,10),meet:pair(x=>x.first),mine:pair(x=>x.t.remote),back:pair(x=>x.t.firstReturn),
    switch:pair(x=>x.t.switch),switches:pair(x=>x.scores.switches),choiceDiff:changed||'-',
    redirects:reroutes.map(e=>e.tick).join(','),withdrawn:c.scores.retreats,upgradeDiff:c.scores.upgrades-b.scores.upgrades})
}
assert.equal(rows.length,9)
console.table(rows)
console.log({T3950:before,T4000:groups,priorChoice,switchedBeforeMeeting,redirects,priorRedirects,priorStarts,
  noPressurePreviousSample:pressureFree,gaps:gaps.sort((a,b)=>a-b)})
