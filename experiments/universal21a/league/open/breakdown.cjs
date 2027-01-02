'use strict'
// node breakdown.cjs [0|1|both]   (default: all available complete legs)
// Only read the completed, hash-checked replays. Never inspect guest Memory.
const assert=require('node:assert/strict'),fs=require('node:fs')
const {summary,file}=require('./duel.cjs')
const {read,income}=require('../engine/score.cjs')
const pinned=require('./pair.json')
const order=['Greed','TooAngel']
const notes=[
  '每組固定依 Greed、TooAngel 排列。gap 為 Greed 減 TooAngel。僅供換位診斷，單一已知地圖無法證明因果或全服排名。',
  '每段含起訖 tick。流量為段內增量，end 與樣本為期末狀態。初始能源不算採出。net 為主房採出加觀測到的外礦交貨，扣孵化、主房建設維修、塔與可核對的強化能源。升級花費另列。',
  'returned 表示跨境載回，delivered 僅追蹤回家後的首次直接轉交。容器、地面中轉或自用可能漏記。戰損造價包含在先前的孵化支出，未重複扣款。',
  '同房、近距離與實際受擊分列。距離與建物取 T1 和每 50 tick 的畫面，不能定位每次交戰。死亡只認同 tick 受擊後被摧毀的單位。攻擊事件可能包括攻擊控制器。',
  '結構限回放中有記錄者。道路和容器以所在主房計，不能推定所有權。活躍單位不含孵化中。無受擊不代表沒有競爭。'
]

function running(f,i){
  const s=f.scores[i],l=f.ledger[i],c=f.cost[i]
  const row={upgrades:s.upgrades,upgradeEnergy:c.upgrade,local:s.harvest-s.remoteHarvest,
    remote:s.remoteHarvest,returned:s.returned,delivered:f.flow[i].delivered,
    spawn:c.spawn,build:c.build,repair:c.repair,tower:c.tower,boost:c.boostEnergy??0,
    attacks:s.attacks,hits:s.hitsTaken,damage:l.damage,attackDeaths:l.attackDeaths,
    lostCost:l.lostCost,lostCargo:l.lostCargo,net:income(f,i)}
  for(const [key,n] of Object.entries(row))assert(Number.isFinite(n),'missing '+key+' at '+f.tick)
  return row
}
function delta(x,y){
  return Object.fromEntries(Object.entries(x).map(([key,n])=>[key,n-(y?.[key]??0)]))
}
function scene(f,ids,homes){
  const units=ids.map(i=>f.creeps.filter(c=>c[0]===i))
  const sides=ids.map((i,j)=>{
    const s=f.scores[i],l=f.ledger[i],home=homes[j]
    const buildings={extension:0,tower:0,storage:0,constructionSite:0,road:0,container:0}
    for(const [room,,,type] of f.structures)if(room===home&&Object.hasOwn(buildings,type))buildings[type]++
    assert.equal(units[j].length,s.alive)
    return {rcl:s.rcl,alive:s.alive,away:s.outside,inRivalHome:units[j].filter(c=>c[1]===homes[1-j]).length,
      spawning:l.spawningValue>0,liquid:l.liquid,bank:s.bank,storageEnergy:l.storageEnergy,buildings}
  })
  let distance=null
  for(const [,r,x,y] of units[0])for(const [,q,a,b] of units[1]){
    if(q!==r)continue
    const n=Math.max(Math.abs(x-a),Math.abs(y-b))
    if(distance===null||n<distance)distance=n
  }
  return {tick:f.tick,distance,sides}
}
function breakdown(d,p){
  assert.equal(d.seed,p.seed)
  assert.equal(d.rotation,p.leg)
  assert.equal(d.variant,p.variant)
  assert.equal(d.limit,p.limit)
  assert.deepEqual(d.rooms,p.rooms)
  assert.deepEqual(d.coords,p.coords)
  assert.deepEqual(d.controllers,p.controllers)
  const frames=d.frames
  assert.equal(frames.length,p.limit/50+1)
  for(const [k,f] of frames.entries())assert.equal(f.tick,k*50||1,'missing or out-of-order sample')
  const check=summary(d,p)
  const ids=[p.leg,1-p.leg],homes=ids.map(i=>d.players[i].room)
  const players=ids.map(i=>check.sides[i])
  assert.deepEqual(players.map(a=>a.player),['PoolBunker','PoolRim','PoolBoundary'].includes(p.variant)?['Greed','Overmind']:order)
  const samples=frames.map(f=>scene(f,ids,homes))
  const totals=frames.map(f=>ids.map(i=>running(f,i)))
  const range=(start,k)=>{
    const sides=ids.map((_,j)=>delta(totals[k][j],totals[start]?.[j]))
    const end=samples[k].sides
    return {from:start<0?1:frames[start].tick+1,through:frames[k].tick,sides,gap:delta(...sides),
      liquidGap:end[0].liquid-end[1].liquid,end}
  }
  const windows=[]
  let start=-1
  for(let k=1;k<frames.length;k++)if(frames[k].tick%2000===0||k===frames.length-1){
    windows.push(range(start,k))
    start=k
  }
  const pair=d.pairs[0]
  const firstHit=ids.map(i=>d.players[i].milestones?.hit??null)
  const firstLoss=ids.map((_,j)=>{
    const k=totals.findIndex(a=>a[j].attackDeaths>0)
    return k<0?null:[k===0?1:frames[k-1].tick+1,frames[k].tick]
  })
  const prior=tick=>{
    // Do not assign an entire 50 tick bin to the pre-contact side.
    if(tick===null||tick===1)return null
    const k=frames.findIndex(f=>f.tick>=tick)
    assert(k>0,'bad event timestamp')
    return range(-1,k-1)
  }
  const hits=firstHit.filter(t=>t!==null)
  const beforeRoom=prior(pair.first),beforeHit=prior(hits.length?Math.min(...hits):null)
  const observation=s=>!s?null:{through:s.through,guestBehindInProgress:s.gap.upgrades>0,
    guestBehindInNet:s.gap.net>0,guestBehindInLocal:s.gap.local>0}
  const contact={firstRoom:pair.first,roomTicks:pair.roomTicks,nearTicks:pair.nearTicks,
    firstNearSample:samples.find(s=>s.distance!==null&&s.distance<=3)?.tick??null,
    firstHit,firstLoss,opening:{beforeRoom:observation(beforeRoom),beforeHit:observation(beforeHit)},
    beforeRoom,beforeHit}
  const total=range(-1,frames.length-1)
  for(const [j,x] of total.sides.entries())for(const [key,n] of Object.entries(x))
    assert.equal(windows.reduce((s,w)=>s+w.sides[j][key],0),n)
  return {seed:d.seed,leg:p.leg,valid:check.valid,players,contact,windows,total,samples}
}

function report(arg){
  assert([undefined,'0','1','both'].includes(arg),'expected 0, 1 or both')
  const requested=pinned.filter(p=>arg==null?fs.existsSync(file(p)):arg==='both'||+arg===p.leg)
  assert(requested.length,'no completed replays')
  const legs=requested.map(p=>breakdown(read(file(p)),p))
  return {order,notes,paired:legs.length===2&&legs.every(l=>l.valid),legs}
}
if(require.main===module)console.log(JSON.stringify(report(process.argv[2])))
module.exports={breakdown,report}
