'use strict'
// Offline evaluation of complete measured policies, never a new game trace.
// A DP path keeps only policy IDs that realize its entire observed prefix on
// EVERY training map. Equal RCL, tick or bank alone cannot unlock a suffix.
const assert=require('node:assert/strict')
const stages=[3000,6000,8000,10000,12000,15000,18000,20000]
const all=Array.from({length:9},(_,i)=>'H'+i)
const groups={fixed:all.slice(0,5),stage:all.slice(5,7),dynamic:all.slice(7),all}
const total=values=>values.reduce((a,b)=>a+b,0)
function value(s,l){
  const parts=[l.liquid,s.upgrades,l.creepValue,l.spawningValue,l.builtValue]
  assert(parts.every(v=>Number.isFinite(v)&&v>=0),'invalid asset or upgrade')
  return l.liquid+s.upgrades+(l.creepValue+l.spawningValue+l.builtValue)/2
}
function trajectory(r){
  const id=r.variant
  assert(all.includes(id)&&r.n===20000,'incomplete or unknown H trajectory')
  const index=version=>{
    const seats=r.players.map(p=>p.version)
    assert.equal(seats.filter(s=>s===version).length,1)
    return seats.indexOf(version)
  }
  const a=index('V21.A'),b=index('V10')
  assert.deepEqual(r.splits.map(s=>s.tick),stages,'unexpected milestones')
  const events=r.switches
  assert.equal(events[0]?.tick,1,'missing opening')
  assert.equal(events[0].phase,id==='H1'?'E':'F')
  for(const [i,x] of events.entries()){
    assert(Number.isInteger(x.tick)&&x.tick<=r.n&&['F','E'].includes(x.phase))
    if(i)assert(x.tick>events[i-1].tick&&x.phase!==events[i-1].phase,'invalid transition')
  }
  let previous=0
  const path=r.splits.map(({tick,scores,ledger},j)=>{
    const from=stages[j-1]||0
    const switches=events.filter(x=>x.tick>from&&x.tick<=tick)
      .map(x=>[x.tick,x.phase==='E'&&id==='H8'?'E+risk':x.phase])
    const left=value(scores[a],ledger[a]),right=value(scores[b],ledger[b])
    const gap=left-right,change=gap-previous
    previous=gap
    return {switches,left,right,change}
  })
  return {path,gap:previous,count:events.length-1}
}
function compile(rounds){
  const maps=new Map()
  for(const r of rounds){
    assert(Number.isSafeInteger(r.seed)&&Number.isInteger(r.i)&&r.i>=0&&r.i<3,'invalid seed or seat')
    if(!maps.has(r.seed))maps.set(r.seed,{seed:r.seed,i:r.i,runs:{}})
    const map=maps.get(r.seed)
    assert(map.i===r.i&&!map.runs[r.variant],'duplicate or misaligned seat')
    map.runs[r.variant]=trajectory(r)
  }
  assert.equal(maps.size,3,'three maps required')
  const list=[...maps.values()].sort((a,b)=>a.i-b.i||a.seed-b.seed)
  for(const map of list)assert(all.every(v=>map.runs[v]),'incomplete policy matrix')
  return list
}
function score(maps,variant){
  const runs=maps.map(m=>m.runs[variant])
  return {variant,gap:total(runs.map(t=>t.gap)),wins:runs.filter(t=>t.gap>0).length,
    ties:runs.filter(t=>t.gap===0).length,maxSwitches:Math.max(...runs.map(t=>t.count))}
}
function choose(maps,variants){
  // Build a tree of observed *joint* prefixes. The same policy must survive
  // every branch, even if a controller reacts differently on different maps.
  const root={children:new Map()}
  for(const variant of variants){
    let node=root
    for(let j=0;j<stages.length;j++){
      const edges=maps.map(m=>m.runs[variant].path[j])
      const key=JSON.stringify(edges)
      if(!node.children.has(key))node.children.set(key,{children:new Map(),reward:total(edges.map(e=>e.change))})
      node=node.children.get(key)
    }
    if(!node.variant||variant<node.variant)node.variant=variant
  }
  // Back up incremental gaps. Uniform opening stocks imply zero opening gap.
  function best(node){
    if(node.variant)return {variant:node.variant,gap:0}
    let winner
    for(const child of node.children.values()){
      const {variant,gap:tail}=best(child),gap=child.reward+tail
      if(!winner||gap>winner.gap||gap===winner.gap&&variant<winner.variant)winner={variant,gap}
    }
    return winner
  }
  const winner=best(root)
  assert.equal(winner.gap,score(maps,winner.variant).gap,'unobserved trajectory')
  return winner
}
function summarize(data){
  const maps=compile(Array.isArray(data)?data:data.rounds)
  const result={seeds:maps.map(m=>m.seed),policies:all.map(id=>score(maps,id)),groups:{}}
  for(const [key,ids] of Object.entries(groups)){
    const {variant:winner,gap}=choose(maps,ids)
    const folds=maps.map(test=>{
      const {variant,gap:trainGap}=choose(maps.filter(m=>m!==test),ids)
      return {seed:test.seed,variant,trainGap,gap:test.runs[variant].gap}
    })
    result.groups[key]={winner,gap,wins:score(maps,winner).wins,
      cvGap:total(folds.map(f=>f.gap)),cvWins:folds.filter(f=>f.gap>0).length,folds}
  }
  const picks=maps.map(m=>({seed:m.seed,...choose([m],all)}))
  result.oracle={gap:total(picks.map(p=>p.gap)),wins:picks.filter(p=>p.gap>0).length,picks}
  return result
}
module.exports={summarize}
if(require.main===module){
  const text=require('node:fs').readFileSync(process.argv[2],'utf8')
  console.log(JSON.stringify(summarize(JSON.parse(text)),null,2))
}
