'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const RCL5_TOTAL=585200
function parseCsv(file){
 const lines=fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'').trim().split(/\r?\n/)
 const headers=lines[0].split(',')
 return lines.slice(1).map(line=>{
   const cols=line.split(',')
   return Object.fromEntries(headers.map((h,i)=>[h,cols[i]]))
 })
}
function loadTrajectories(econRoot=path.resolve(__dirname,'..')){
 const econ=parseCsv(path.join(econRoot,'screeps-economy.csv'))
 const growth=parseCsv(path.join(econRoot,'growth.csv'))
 const tri=parseCsv(path.join(econRoot,'tri','intervals.csv'))
 const trajectories=[]
 for(const row of econ){
   const pts=growth.filter(g=>g.mode===row.policy&&g.side===row.side)
   const byTick=Object.fromEntries(pts.map(p=>[+p.tick,{
     upgrades:+p.upgrades,returned:+p.returned,spent:+p.spent,rcl:+p.rcl
   }]))
   trajectories.push({
     group:'2p-'+row.side,
     id:`2p:${row.policy}:${row.side}`,
     policy:row.policy,
     seat:row.side,
     rcl4:+row.rcl4,
     rcl5:+row.rcl5,
     upgrades50k:+row.upgrades,
     spent50k:+row.spent,
     byTick
   })
 }
 for(const player of ['West','East','North']){
   const pts=tri.filter(r=>r.player===player)
   const last=pts.at(-1)
   const rcl4Row=pts.find(r=>+r.rcl>=4)
   const rcl5Row=pts.find(r=>r.rcl5_tick)
   const byTick=Object.fromEntries(pts.map(p=>[+p.end_inclusive,{
     upgrades:+p.upgrades_total,returned:+p.returned_total,spent:+p.spent_total,rcl:+p.rcl
   }]))
   trajectories.push({
     group:'3p-11989',
     id:`3p:${player}:${last.policy}`,
     policy:last.policy,
     seat:player,
     rcl4:rcl4Row?+rcl4Row.end_inclusive:null,
     rcl5:+rcl5Row.rcl5_tick,
     upgrades50k:+last.upgrades_total,
     spent50k:+last.spent_total,
     byTick
   })
 }
 return trajectories
}
function projectRcl5(curUpgrades,prevUpgrades,horizon,windowTicks=5000){
 const slope=(curUpgrades-prevUpgrades)/windowTicks
 assert(slope>0,'non-positive upgrade slope')
 return {
   slopePerTick:+slope.toFixed(4),
   projectedRcl5:Math.round(horizon+Math.max(0,RCL5_TOTAL-curUpgrades)/slope)
 }
}
function validateHorizons(horizons=[10000,12500,15000,20000],econRoot){
 const series=loadTrajectories(econRoot)
 return horizons.map(H=>{
   let withinPairs=0,withinUpOk=0,withinProjOk=0,allPairs=0,allProjOk=0
   const absErrors=[]
   const rows=series.map(s=>{
     const cur=s.byTick[H],prev=s.byTick[H-5000]
     assert(cur&&prev,`missing sample at ${H} for ${s.id}`)
     const {slopePerTick,projectedRcl5}=projectRcl5(cur.upgrades,prev.upgrades,H,5000)
     const err=projectedRcl5-s.rcl5
     absErrors.push(Math.abs(err))
     return {
       id:s.id,group:s.group,rclAtH:cur.rcl,upgradesAtH:cur.upgrades,spentAtH:cur.spent,
       slopePerTick,projectedRcl5,actualRcl5:s.rcl5,errorTicks:err
     }
   })
   for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
     const a=rows[i],b=rows[j]
     if(a.actualRcl5===b.actualRcl5)continue
     allPairs++
     if((a.projectedRcl5<b.projectedRcl5)===(a.actualRcl5<b.actualRcl5))allProjOk++
     if(a.group!==b.group)continue
     withinPairs++
     if((a.upgradesAtH>b.upgradesAtH)===(a.actualRcl5<b.actualRcl5))withinUpOk++
     if((a.projectedRcl5<b.projectedRcl5)===(a.actualRcl5<b.actualRcl5))withinProjOk++
   }
   absErrors.sort((a,b)=>a-b)
   return {
     horizon:H,
     withinGroupPairs:withinPairs,
     withinGroupUpgradesMatch:withinUpOk,
     withinGroupUpgradesPct:+(100*withinUpOk/withinPairs).toFixed(2),
     withinGroupProjectedMatch:withinProjOk,
     withinGroupProjectedPct:+(100*withinProjOk/withinPairs).toFixed(2),
     allPairsProjectedPct:+(100*allProjOk/allPairs).toFixed(2),
     medianAbsErrorTicks:absErrors[Math.floor(absErrors.length/2)],
     maxAbsErrorTicks:absErrors.at(-1),
     rows
   }
 })
}
function summarizeRun(runDir,windowTicks=5000){
 const summaryFile=fs.existsSync(path.join(runDir,'result.json'))?'result.json':'progress.json'
 const summary=JSON.parse(fs.readFileSync(path.join(runDir,summaryFile),'utf8'))
 const lines=fs.readFileSync(path.join(runDir,'frames.ndjson'),'utf8').trim().split('\n').map(JSON.parse)
 const endFrame=lines.at(-1)
 assert.equal(endFrame.tick,summary.end)
 const startTick=Math.max(1,endFrame.tick-windowTicks)
 const baseFrame=lines.find(f=>f.tick===startTick)||lines[0]
 const span=Math.max(1,endFrame.tick-baseFrame.tick)
 const players=summary.players.map((p,i)=>{
   const cur=endFrame.scores[i],prev=baseFrame.scores[i]
   const upDelta=cur.upgrades-prev.upgrades
   const retDelta=cur.returned-prev.returned
   const spentDelta=cur.spent-prev.spent
   const slope=upDelta/span
   const projectedRcl5=p.milestones.rcl5|| (slope>0?Math.round(endFrame.tick+Math.max(0,RCL5_TOTAL-cur.upgrades)/slope):null)
   return {
     name:p.name,
     room:summary.rooms[p.room],
     policy:p.policy,
     rcl:cur.rcl,
     rcl3:p.milestones.rcl3||null,
     rcl4:p.milestones.rcl4||null,
     rcl5:p.milestones.rcl5||null,
     projectedRcl5,
     upgrades:cur.upgrades,
     returned:cur.returned,
     remoteHarvest:cur.remoteHarvest,
     spent:cur.spent,
     economicTotal:cur.upgrades+cur.spent,
     spawnSharePct:+((100*cur.spent)/Math.max(1,cur.upgrades+cur.spent)).toFixed(2),
     steadyUpgradePerTick:+slope.toFixed(3),
     steadyReturnPerTick:+(retDelta/span).toFixed(3),
     steadySpentPerTick:+(spentDelta/span).toFixed(3)
   }
 })
 return {
   seed:summary.seed,
   mode:summary.mode,
   vacant:summary.vacant??6,
   end:summary.end,
   verified:Boolean(summary.verified),
   rate:summary.rate,
   elapsedSec:summary.elapsed?+(summary.elapsed/1000).toFixed(1):null,
   window:[baseFrame.tick,endFrame.tick],
   players
 }
}
// Build a two-stage screening plan:
// 1. Canonical vacant corner vac6 has two distinct structural graph roles on
//    the 3x3 board: apex seat 2 (between two occupied neighbours 0 and 8) and
//    wing seat 0/8 (adjacent to one rival and the vacant corner 6).
// 2. Across 3 seeds x (1 rush-all baseline + apex/wing focal tests) at 15,000
//    ticks in --screen mode, wall-clock drops from ~12.7h (single-seed 56x50k)
//    to about 50 minutes while testing 3 maps instead of 1.
function planScreening({
 seeds=[11989,41019,59366],
 policies=['avoid-recycle','open'],
 vacant=6,
 focalSeats,
 screenTicks=15000,
 fullMinutes=40,
 lanes=3,
 screenOverheadFactor=0.82
}={}){
 const corners=[0,2,6,8].filter(c=>c!==vacant)
 assert.equal(corners.length,3,'invalid vacant corner')
 const apex=8-vacant
 const selected=focalSeats??[apex,corners.find(c=>c!==apex)]
 assert(selected.every(c=>corners.includes(c)),'focal seats must be occupied')
 const stage1=[]
 for(const seed of seeds){
   const baseSeats=Object.fromEntries(corners.map(c=>[c,'rush']))
   const baseId=`s${seed}-vac${vacant}-rush-all`
   stage1.push({
     id:baseId,seed,vacant,ticks:screenTicks,role:'baseline',focal:null,policy:'rush',seats:baseSeats,
     cmd:`node --no-node-snapshot bench.cjs ${baseId} ${screenTicks} rush 3 --screen --seed=${seed} --vacant=${vacant} --seats=${corners.map(c=>c+':rush').join(',')}`
   })
   for(const seat of selected)for(const policy of policies){
     const seats=Object.fromEntries(corners.map(c=>[c,c===seat?policy:'rush']))
     const id=`s${seed}-vac${vacant}-f${seat}-${policy}`
     stage1.push({
       id,seed,vacant,ticks:screenTicks,role:seat===apex?'apex':'wing',focal:seat,policy,seats,baseline:baseId,
       cmd:`node --no-node-snapshot bench.cjs ${id} ${screenTicks} ${policy} 3 --screen --seed=${seed} --vacant=${vacant} --seats=${corners.map(c=>c+':'+seats[c]).join(',')}`
     })
   }
 }
 const perScreenMin=+(fullMinutes*(screenTicks/50000)*screenOverheadFactor).toFixed(2)
 const naive56={
   games:56,ticks:50000,seeds:1,
   serialMinutes:56*fullMinutes,
   parallelMinutes:Math.ceil(56/lanes)*fullMinutes
 }
 const stage1Cost={
   games:stage1.length,ticks:screenTicks,seeds:seeds.length,
   perGameMinutes:perScreenMin,
   serialMinutes:+(stage1.length*perScreenMin).toFixed(1),
   parallelMinutes:+(Math.ceil(stage1.length/lanes)*perScreenMin).toFixed(1)
 }
 return {naive56,stage1Cost,speedupVsNaive56:+(naive56.parallelMinutes/stage1Cost.parallelMinutes).toFixed(2),stage1}
}
if(require.main===module){
 const [sub='validate',arg]=process.argv.slice(2)
 if(sub==='validate')console.log(JSON.stringify(validateHorizons(),null,2))
 else if(sub==='plan')console.log(JSON.stringify(planScreening(),null,2))
 else if(sub==='run')console.log(JSON.stringify(summarizeRun(path.resolve(__dirname,'runs',arg)),null,2))
 else throw Error('Usage: node fast-screen.cjs [validate|plan|run <id>]')
}
module.exports={loadTrajectories,projectRcl5,validateHorizons,summarizeRun,planScreening}
