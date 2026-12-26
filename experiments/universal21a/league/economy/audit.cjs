'use strict'
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {read}=require('../engine/score.cjs')
const lock=require('../../v22/protocol.json')
// First six completed O/P pairs. Freeze membership independent of later finishes.
const seeds=[361043905,438345437,649739213,680260083,896609447,917298380]
const sum=(arr,k)=>arr.reduce((n,x)=>n+x[k],0)
const totals=['local','delivered','spawn','military','lostCost','homeCars','remoteCars','upgraderSpawn',
  'workTicks','rangeWork','emptyWork','usedWork','frames','busy','idleWithBank','idleWithLowBank','dryWindows','windows']
function combine(rows){
  const report=Object.fromEntries(totals.map(k=>[k,sum(rows,k)]))
  const pct=(a,b)=>Math.round(a/b*10000)/100
  return {...report,emptyPct:pct(report.emptyWork,report.workTicks),busyPct:pct(report.busy,report.frames),
    unusedInRange:report.rangeWork-report.usedWork}
}
function inspect(d){
  assert(d.complete&&d.limit===70000&&d.recorded===d.limit)
  const map=lock.maps.find(m=>m.seed===d.seed)
  assert.equal(d.rotation,map.rotation)
  assert.deepEqual(d.players.map(p=>p.hash),map.programs[d.variant])
  const i=d.players.findIndex(p=>p.version==='V21.A')
  assert(i>=0)
  const intervals=[]
  for(let end=25000;end<=70000;end+=5000){
    const g=d.frames[end/50],h=d.frames[end/50-100]
    assert.equal(g.tick,end)
    assert.equal(h.tick,end-5000)
    const delta=(key,k)=>g[key][i][k]-h[key][i][k]
    const a=g.account.sides[i],b=h.account.sides[i]
    const span=d.frames.slice(end/50-99,end/50+1)
    const cost=Object.fromEntries(['spawn','homeCars','remoteCars','upgraderSpawn','workTicks','rangeWork','emptyWork','usedWork']
      .map(k=>[k,delta('cost',k)]))
    intervals.push({...cost,frames:span.length,busy:span.filter(z=>z.ledger[i].spawningValue>0).length,
      idleWithBank:span.filter(z=>z.scores[i].bank>=400&&!z.ledger[i].spawningValue).length,
      idleWithLowBank:span.filter(z=>z.scores[i].bank<300&&!z.ledger[i].spawningValue).length,
      local:delta('scores','harvest')-delta('scores','remoteHarvest'),delivered:delta('flow','delivered'),
      military:a.raidCost+a.escortCost-b.raidCost-b.escortCost,lostCost:delta('ledger','lostCost'),
      dryWindows:Number(5*cost.emptyWork>cost.workTicks),windows:1})
  }
  return {seed:d.seed,v:d.variant,...combine(intervals)}
}
function audit(dir=path.join(__dirname,'../../v22/results')){
  const rows=[]
  for(const seed of seeds)for(const v of ['O','P']){
    const m=lock.maps.find(m=>m.seed===seed)
    const d=inspect(read(path.join(dir,[v,seed,m.rotation,70000].join('-')+'.json.gz')))
    assert.equal(d.seed,seed)
    assert.equal(d.v,v)
    rows.push(d)
  }
  return {start:20000,end:70000,window:5000,total:combine(rows),rows}
}
module.exports={audit,inspect,seeds,combine}
if(require.main===module){
  const data=audit(process.argv[2])
  fs.writeFileSync(path.join(__dirname,'sample.json'),JSON.stringify(data,null,2)+'\n')
  console.log(data.total)
}
