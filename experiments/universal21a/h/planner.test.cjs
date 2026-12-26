'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {summarize}=require('./planner.cjs')

// Synthetic traces with deliberately contradictory stage winners. They are
// fixtures for bookkeeping only and are never merged with match outputs.
function matrix(gap){
  const rounds=[]
  const zero={liquid:0,creepValue:0,spawningValue:0,builtValue:0}
  for(let i=0;i<3;i++)for(let v=0;v<9;v++){
    const players=['V21.A','V10','V18.C'].map((_,j)=>({version:['V21.A','V10','V18.C'][(i+j)%3]}))
    const switches=[{tick:1,phase:v===1?'E':'F'}]
    if(v>=2)switches.push({tick:([0,0,6000,8000,10000,3700,6700,3600,3600][v])+1,phase:'E'})
    if(v===8)switches.push({tick:11001,phase:'F'})
    const splits=[3000,6000,8000,10000,12000,15000,18000,20000].map(tick=>({
      tick,scores:players.map(p=>({upgrades:tick+(p.version==='V21.A'?gap(i,v,tick):0)})),
      ledger:players.map(()=>({...zero}))
    }))
    rounds.push({variant:'H'+v,n:20000,i,seed:1000+i,players,switches,splits})
  }
  return rounds
}
test('incompatible early lead plus a different late recovery cannot be combined',()=>{
  const rows=matrix((i,v,t)=>v===2?(t===20000?4:300):v===3?(t===20000?6:-250):0)
  const r=summarize({rounds:rows})
  assert.equal(r.groups.fixed.winner,'H3')
  assert.equal(r.groups.all.gap,18)
  assert.equal(r.groups.all.cvGap,18)
  assert.equal(r.oracle.gap,18)
  assert.equal(r.policies[8].maxSwitches,2)
  assert.deepEqual(summarize(rows.reverse()),r)
})
test('the test map cannot select the policy or break a training tie',()=>{
  const rows=matrix((i,v)=>v===i?[103,101,100][i]:-10)
  const r=summarize(rows)
  assert.equal(r.groups.all.winner,'H0')
  assert.equal(r.groups.all.gap,83)
  assert.equal(r.groups.all.cvGap,-30)
  assert.equal(r.groups.all.cvWins,0)
  assert.deepEqual(r.groups.all.folds.map(q=>q.variant),['H1','H0','H0'])
  assert.equal(r.oracle.gap,304)
  assert.equal(r.oracle.wins,3)
  const tie=summarize(matrix((i,v)=>i===0&&v===8?3:0))
  assert.equal(tie.groups.dynamic.folds[0].variant,'H7')
  assert.equal(tie.groups.dynamic.folds[0].gap,0)
  assert.equal(tie.groups.dynamic.winner,'H8')
})
test('each seat uses its own opponent inventory, active and spawning bodies and buildings',()=>{
  const rows=matrix(()=>0)
  for(const r of rows){
    const l=r.splits.at(-1).ledger
    l[r.players.findIndex(p=>p.version==='V10')].liquid=10
    if(r.variant==='H5')Object.assign(l[r.players.findIndex(p=>p.version==='V21.A')],
      {liquid:1,creepValue:4,spawningValue:7,builtValue:10,towerValue:10})
  }
  const r=summarize(rows)
  assert.equal(r.groups.stage.gap,4.5)
  assert.equal(r.groups.stage.winner,'H5')
  assert.equal(r.groups.stage.cvWins,3)
  assert.equal(r.groups.fixed.gap,-30)
})
test('reject incomplete, ambiguous, nonuniform or invalid observations',()=>{
  const rows=matrix(()=>0)
  assert.throws(()=>summarize(rows.slice(1)),/incomplete/)
  assert.throws(()=>summarize(rows.concat(rows[0])),/duplicate/)
  const edit=(fn,message)=>{
    const list=structuredClone(rows)
    fn(list[2])
    assert.throws(()=>summarize(list),message)
  }
  edit(r=>r.splits.pop(),/milestones/)
  edit(r=>{r.switches[1].tick=1},/transition/)
  edit(r=>{r.i=1},/misaligned/)
  edit(r=>{r.splits[4].ledger[0].builtValue=NaN},/invalid asset/)
})
