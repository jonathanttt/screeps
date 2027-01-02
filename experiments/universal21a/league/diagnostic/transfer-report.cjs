'use strict'
// node league/diagnostic/transfer-report.cjs
// Two checkpoints from the SAME completed 20k replays. No partial Greed runs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {read}=require('../engine/score.cjs')
const {validate}=require('../four/publish.cjs')
const {file}=require('./pursuit.cjs')
const {sample}=require('./reach-report.cjs')
const {snapshot}=require('./balance.cjs')
const anchor=require('./anchor-lock.json'),long=require('./pursuit-Long-lock.json')
const ticks=[4000,20000]
const metrics=['score','net','edgeNet','upgrades','local','delivered','spawn','works','lost']
const origins=d=>d.players.map(p=>[p.room,p.spawn])
function side(d,i,t){
  const f=d.frames[t/50],r=sample(d,i,t),b=snapshot(f,i)
  assert.equal(b.net,r.net)
  assert.equal(f.cost[i].upgrade,r.upgrades)
  assert(!f.cost[i].boostEnergy&&!f.cost[i].labIncomplete)
  const rivals=d.players.flatMap((p,j)=>j===i?[]:[{name:p.version,score:sample(d,j,t).score}])
  const strongest=rivals.sort((x,y)=>y.score-x.score)[0]
  return {...Object.fromEntries(metrics.map(k=>[k,r[k]??b[k]])),rival:strongest.name,top:strongest.score}
}
function paired(l){
  const a=anchor[l.index]
  for(const k of ['seed','rotation','ticks','terrain','roles'])assert.deepEqual(l[k],a[k])
  assert.equal(l.ticks,20000)
  assert.equal(l.seat,a.roles[3])
  assert.deepEqual(a.versions,['Dividend','Pace','Harbor','Anchor'])
  assert.deepEqual(l.versions,[...a.versions.slice(0,3),'Long'])
  const x=validate(a,read(path.join(__dirname,'results',a.id+'.json.gz')),true)
  const y=validate(l,read(file(l.id)),true)
  for(const k of ['rooms','terrain','coords','controllers','fixedCodeCache'])assert.deepEqual(x[k],y[k])
  assert.deepEqual(origins(x),origins(y))
  assert.equal(y.rooms[y.players[l.seat].room],l.home)
  assert.deepEqual(y.players.map(p=>p.hash),l.hashes)
  for(const [k,id] of a.roles.entries()){
    const check=k===3?assert.notEqual:assert.equal
    check(a.normalized[k],l.normalized[k])
    check(x.players[id].hash,l.hashes[id])
  }
  const points=ticks.map(t=>({tick:t,anchor:side(x,l.seat,t),long:side(y,l.seat,t)}))
  return {seed:l.seed,rotation:l.rotation,home:l.home,points}
}
function totals(rows,k){
  const all=rows.map(r=>r.points[k]),count=fn=>all.filter(fn).length
  const aggregate=v=>{
    const sum=m=>all.reduce((s,r)=>s+r[v][m],0)
    return {...Object.fromEntries(metrics.map(m=>[m,sum(m)/all.length])),
      first:count(r=>r[v].score>r[v].top),clear20:count(r=>5*r[v].score>=6*r[v].top)}
  }
  const a=aggregate('anchor'),l=aggregate('long')
  const ahead=m=>count(r=>r.long[m]>r.anchor[m])
  const change=m=>Math.round((l[m]/a[m]-1)*10000)/100
  return {tick:ticks[k],n:all.length,anchor:a,long:l,scorePct:change('score'),netPct:change('net'),
    edgePct:change('edgeNet'),higherScore:ahead('score'),higherNet:ahead('net'),
    higherBoth:count(r=>r.long.score>r.anchor.score&&r.long.net>r.anchor.net),
    netSignFlips:count(r=>Math.sign(r.long.net-r.anchor.net)!==Math.sign(r.long.edgeNet-r.anchor.edgeNet))}
}
function report(){
  assert.equal(anchor.length,8)
  assert.deepEqual(long.map(x=>x.index).sort(),[0,1,2,3,4,5,6,7])
  const rows=[...long].sort((a,b)=>a.index-b.index).map(paired)
  const maps=[654740313,268756969].map(seed=>{
    const group=rows.filter(r=>r.seed===seed)
    assert.deepEqual(group.map(r=>r.rotation),[0,1,2,3])
    assert.equal(new Set(group.map(r=>r.home)).size,4)
    return {seed,summary:ticks.map((_,i)=>totals(group,i))}
  })
  return {notes:[
    '兩張已知圖各輪四個起點，兩版分開對戰。重跑波動與對手反應都可能改變差距。兩個時點沿用同一批完整長局。',
    'summary 與 maps 列每局均值。Pct 為 Long 相對 Anchor 的均值增幅，higher 為同座提高場數。first 與 clear20 分別為勝過本場最強對手及領先至少兩成的場數。',
    'net 為主房採出加可追蹤的外礦交貨，扣孵化、建設維修與塔。升級另列。lost 的陣亡造價已含在孵化內。edgeNet 改用跨界載入減載出，只做敏感度檢查。netSignFlips 為兩種口徑下差異方向不一致的場數。'
  ],summary:ticks.map((_,i)=>totals(rows,i)),maps,rows}
}
if(require.main===module){
  const result=report()
  fs.writeFileSync(path.join(__dirname,'transfer-results.json'),JSON.stringify(result)+'\n')
  console.log(result.summary)
  for(const r of result.rows)console.log(r.seed,r.home,r.points.map(({anchor:a,long:l})=>[l.score-a.score,l.net-a.net]))
}
module.exports={report}
