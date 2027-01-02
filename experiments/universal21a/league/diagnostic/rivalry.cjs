'use strict'
// Four participants, one home each and no changes of ownership. Game code
// sees hostile users, positions and cargo in rooms with friendly vision.
// Mask other rooms before constructing the observations. Do not read roles,
// private Memory, map-wide results or future activity from the predictor.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {file}=require('./pursuit.cjs'),{read}=require('../engine/score.cjs')
const {validate}=require('../four/publish.cjs'),{sample}=require('./reach-report.cjs')
function visible(f,seat,homes){
  const rooms=new Set([homes[seat]])
  for(const [i,r] of f.creeps)if(i===seat)rooms.add(r)
  const neutral=new Set([...rooms].filter(r=>!homes.includes(r)))
  return {
    traffic:f.creeps.filter(([i,r])=>i!==seat&&neutral.has(r)).map(c=>[c[0],c[1],c[5]]),
    reserve:[...neutral].map(r=>f.holders[r]).filter(i=>i>=0&&i!==seat),
    controllers:homes.flatMap((r,i)=>i!==seat&&rooms.has(r)?[[i,f.scores[i].rcl,f.scores[i].progress]]:[])
  }
}
function observe(s,w,t){
  for(const [i,r,e] of w.traffic){
    const a=s[i]
    a.cargo+=e
    if(e>0)a.loaded++
    a.active++
    a.rooms.add(r)
  }
  for(const i of w.reserve)s[i].reserved++
  for(const [i,level,progress] of w.controllers)s[i].controller={level,progress,t}
}
function leader(items,key){
  const scores=items.map(pair=>[pair.index,pair[key]])
  const max=Math.max(...scores.map(([,v])=>v))
  const first=scores.filter(([,v])=>v===max)
  return max>0&&first.length===1?first[0][0]:null
}
function cumulative(level,progress){
  const limits=require('@screeps/common/lib/constants').CONTROLLER_LEVELS
  let total=progress
  for(let i=1;i<level;i++)total+=limits[i]
  return total
}
function forecast(d,seat,t,window=3000){
  const homes=d.players.map(p=>p.room)
  const s=homes.map((_,index)=>({index,cargo:0,loaded:0,active:0,reserved:0,rooms:new Set()}))
  for(const f of d.frames){
    if(f.tick>t)break
    const point=visible(f,seat,homes)
    if(f.tick<=t-window){
      point.traffic=[]
      point.reserve=[]
    }
    observe(s,point,f.tick)
  }
  const rivals=s.filter(x=>x.index!==seat).map(x=>({...x,rooms:x.rooms.size}))
  const choices=Object.fromEntries(['cargo','loaded','active','rooms','reserved'].map(k=>[k,leader(rivals,k)]))
  for(const p of rivals){
    const a=p.controller
    if(a)p.pace=cumulative(a.level,a.progress)/a.t
  }
  const known=rivals.filter(x=>x.controller)
  choices.known=leader(known,'pace')
  choices.complete=known.length===rivals.length?choices.known:null
  return {choices,rivals}
}
function game(j){
  const d=validate(j,read(file(j.id)),true)
  assert.equal(d.recorded,20000)
  assert.deepEqual(d.players.map(p=>p.hash),j.hashes)
  const outcomes=d.players.map((p,i)=>{
    const {score,net,delivered,military,lost,local,spawn,truck,upgrades}=sample(d,i,20000)
    const f=d.frames.at(-1),cost=f.cost[i]
    const rest=spawn-military-truck
    assert(rest>=0)
    const bridge={local,truck,rest,other:local+delivered-spawn-net,gap:net-upgrades,upgrades,
      liquid:f.ledger[i].liquid,empty:cost.emptyWork,work:cost.workTicks}
    assert.equal(bridge.other,cost.build+cost.repair+cost.tower+(cost.boostEnergy||0))
    const oppLoss=d.frames.at(-1).account.combat[i].reduce((n,o,k)=>n+(k===i?0:o.lostCost),0)
    return {index:i,player:p.version,score,net,delivered,military,lost,oppLoss,bridge}
  })
  assert.equal(outcomes.reduce((s,p)=>s+p.lost-p.oppLoss,0),0)
  const best=leader(outcomes.filter(x=>x.index!==j.seat),'score')
  assert.notEqual(best,null)
  const stages=[4000,10000,15000].map(t=>{
    const {choices,rivals}=forecast(d,j.seat,t)
    const current=d.players.map((_,i)=>sample(d,i,t).score)
    const order=outcomes.map(o=>o.index).sort((a,b)=>current[b]-current[a])
    // Evaluation only. This information is unavailable to forecast().
    const f=d.frames.find(f=>f.tick===t)
    const others=current.map((score,index)=>({score,index,
      progress:cumulative(f.scores[index].rcl,f.scores[index].progress)})).filter(o=>o.index!==j.seat)
    const oracle={score:leader(others,'score'),controller:leader(others,'progress')}
    return {t,choices,rivals,current,oracle,winnerPosition:1+order.indexOf(leader(outcomes,'score'))}
  })
  return {seed:j.seed,rotation:j.rotation,home:j.home,index:j.index,seat:j.seat,variant:j.variant,outcomes,best,stages}
}
function summarize(games){
  assert(games.length)
  const players={}
  for(const g of games){
    for(const p of g.outcomes){
      const a=players[p.player]||={n:0,first:0,military:0,lost:0,oppLoss:0}
      a.n++
      if(leader(g.outcomes,'score')===p.index)a.first++
      for(const k of ['military','lost','oppLoss'])a[k]+=p[k]
    }
  }
  const screens=[0,1,2].map(k=>{
    const x=games.map(g=>g.stages[k])
    const keys=Object.keys(x[0].choices)
    return {tick:x[0].t,first:x.filter(a=>a.winnerPosition===1).length,topTwo:x.filter(a=>a.winnerPosition<=2).length,
      oracleScore:x.filter((a,i)=>a.oracle.score===games[i].best).length,
      oracleController:x.filter((a,i)=>a.oracle.controller===games[i].best).length,
      sawAll:x.filter(a=>a.rivals.every(r=>r.controller)).length,
      seenRecently:x.filter(a=>a.rivals.every(r=>r.controller&&a.t-r.controller.t<3000)).length,
      everSawBest:x.filter((a,i)=>a.rivals.find(r=>r.index===games[i].best).controller).length,
      signals:Object.fromEntries(keys.map(n=>[n,{called:x.filter(a=>a.choices[n]!=null).length,
        correct:x.filter((a,i)=>a.choices[n]===games[i].best).length}]))}
  })
  return {count:games.length,players,screens}
}
if(require.main===module){
  const variants=process.argv.includes('--clear')?['Clear']:['Long','Greed']
  const games=variants.flatMap(v=>require('./pursuit-'+v+'-lock.json').map(game))
  assert.equal(games.length,8*variants.length)
  const report={games,summary:summarize(games),bySeed:[...new Set(games.map(g=>g.seed))].map(seed=>({seed,...summarize(games.filter(g=>g.seed===seed))}))}
  fs.writeFileSync(path.join(__dirname,variants.length===1?'rivalry-clear.json':'rivalry-results.json'),JSON.stringify(report)+'\n')
  console.log(JSON.stringify(report.summary))
}
module.exports={visible,observe,forecast,leader,game,summarize}
