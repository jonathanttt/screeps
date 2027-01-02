'use strict'
// Accounting sensitivity only. Neither border crossings nor physical stock
// changes replace the pre-registered credit and selection rules.
const assert=require('node:assert/strict'),path=require('node:path')
const {income,read}=require('../engine/score.cjs')
const {validate}=require('../four/publish.cjs')
function snapshot(f,i){
  const s=f.scores[i],flow=f.flow[i],cost=f.cost[i],assets=f.ledger[i],battle=f.account.sides[i]
  const home=s.harvest-s.remoteHarvest,border=flow.inbound-flow.outbound
  const military=battle.raidCost+battle.escortCost,civilian=cost.spawn-military
  const works=cost.build+cost.repair+cost.tower+(cost.boostEnergy??0)
  const net=income(f,i),edgeNet=home+border-cost.spawn-works
  assert.equal(net,home+flow.delivered-civilian-military-works)
  assert.equal(edgeNet-net,border-flow.delivered)
  return {home,harvest:s.remoteHarvest,border,delivered:flow.delivered,military,civilian,works,net,edgeNet,
    upgrades:s.upgrades,liquid:assets.liquid,transit:flow.transit}
}
const arithmetic=(a,b,op)=>Object.fromEntries(Object.entries(a).map(([key,value])=>[key,op(value,b[key])]))
const subtract=(a,b)=>arithmetic(a,b,(x,y)=>x-y)
function measure(d,seat,start,end){
  const lookup=t=>{
    const frame=d.frames[t/50]
    assert.equal(frame.tick,t)
    return snapshot(frame,seat)
  }
  return subtract(lookup(end),lookup(start))
}
function compare(games,a,b,start,end){
  // Compare the same physical starts across rotations, then take the mean.
  assert.equal(games.length,4)
  const at=(version,seat)=>{
    const matches=games.filter(d=>d.players[seat].version===version)
    assert.equal(matches.length,1)
    return measure(matches[0],seat,start,end)
  }
  const seats=[0,1,2,3].map(i=>subtract(at(a,i),at(b,i)))
  const mean=seats.reduce((a,b)=>arithmetic(a,b,(x,y)=>x+y))
  for(const k of Object.keys(mean))mean[k]/=4
  return {start,end,mean,seats,flips:Math.sign(mean.net)!==Math.sign(mean.edgeNet)}
}
function audit(dir,jobs,a,b){
  return [...new Set(jobs.map(j=>j.seed))].map(seed=>{
    const games=jobs.filter(j=>j.seed===seed).map(j=>{
      assert.equal(j.ticks,20000)
      return validate(j,read(path.join(dir,'results',j.id+'.json.gz')),true)
    })
    const ranges=[[5000,10000],[10000,15000],[15000,17500],[17500,20000],[15000,20000]]
    return {seed,a,b,windows:ranges.map(([s,t])=>compare(games,a,b,s,t))}
  })
}
if(require.main===module){
  const groups={
    playoff:()=>audit(path.join(__dirname,'../evolve'),require('../evolve/final.json').jobs,'Push2','E'),
    expansion:()=>audit(__dirname,require('./expansion-lock.json'),'Hybrid','Rally'),
    cup:()=>audit(__dirname,require('./cup.json'),...require('./selected.json').top)
  }
  const data=groups[process.argv[2]||'playoff']()
  if(process.argv.includes('--json'))console.log(JSON.stringify(data))
  else for(const {seed,a,b,windows} of data){
    console.log(seed,a,'minus',b)
    console.table(windows.map(({start,end,mean,flips})=>({start,end,...mean,flips})))
  }
}
module.exports={audit,compare,measure,snapshot}
