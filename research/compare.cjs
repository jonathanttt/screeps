'use strict'
// Read-only analysis of published G. No game client, server or npm packages.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const assert=require('node:assert/strict'),zlib=require('node:zlib')
const local=process.argv[2]
const ticks=[1,1500,3000,6000,10000,15000,20000]
const versions=['v21n','v21o','v21p']
const labels=['P','V10','Counter+']
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
async function get(name){
 if(local)return fs.readFileSync(path.resolve(local,name))
 const response=await fetch('https://jonathanttt.github.io/screeps/'+name)
 if(!response.ok)throw Error(name+' '+response.status)
 return Buffer.from(await response.arrayBuffer())
}
const mean=(rows,f)=>rows.reduce((s,r)=>s+f(r),0)/rows.length
const round=x=>Math.round(x*100)/100
function snapshot(f,i){
 const l=f.ledger[i],s=f.scores[i],c=f.cost[i],e=f.account.sides[i],m=e.raidCost+e.escortCost
 const power=(l.creepValue+l.spawningValue)/2,built=l.builtValue/2
 return {score:l.liquid+s.upgrades+power+built,upgrade:s.upgrades,cash:l.liquid,power,built,
  local:s.harvest-s.remoteHarvest,external:s.remoteHarvest,returned:s.returned,delivered:f.flow[i].delivered,
  spawn:c.spawn,army:m,raid:e.raidCost,escort:e.escortCost,civil:c.spawn-m,construction:c.build,repair:c.repair,
  losses:l.attackDeaths,deadBodyCost:l.lostCost,deadCargo:l.lostCargo,remoteCars:c.remoteCars,homeCars:c.homeCars,
  upgraderCost:c.upgraderSpawn,reserve:s.reserve,rcl:s.rcl,stored:l.storageEnergy}
}
function avg(rows){
 return Object.fromEntries(Object.keys(rows[0]).map(k=>[k,round(mean(rows,r=>r[k]))]))
}
async function main(){
 const series=[],runs=[]
 let drawn
 for(const version of versions){
  const manifest=JSON.parse(await get(version+'/manifest.json'))
  const records=manifest.matches
  assert.equal(records.length,10)
  assert(!manifest.fixture)
  const seats=records.map(r=>[r.seed,r.terrain,r.rotation,r.labels,r.v10Hash,r.counterHash])
  assert.equal(new Set(seats.map(r=>r[0])).size,10)
  if(drawn)assert.deepEqual(seats,drawn)
  drawn=seats
  const players=records.map(r=>r.candidate)
  const margins=records.map(r=>r.candidate-r.third)
  series.push({version,mean:round(mean(players,x=>x)),vsCounter:round(mean(margins,x=>x)),v10Wins:records.filter(r=>r.candidate>r.v10).length,
   counterWins:margins.filter(x=>x>0).length,dual:records.filter(r=>r.candidate*5>=r.v10*6&&r.candidate>r.third).length})
  if(version!=='v21p')continue
  for(const r of records){
   assert(/^P-[0-9-]+[a-f0-9]+\.bin$/.test(r.file))
   const raw=await get(version+'/'+r.file)
   assert.equal(sha(raw),r.sha)
   const d=JSON.parse(zlib.gunzipSync(raw))
   assert.equal(d.seed,r.seed)
   assert.equal(d.limit,20000)
   assert.equal(d.engine,'4.4.3')
   assert.deepEqual(r.roles.map(i=>d.players[i].version),['V21.A','V10','V18.C'])
   const stages=ticks.map(tick=>r.roles.map(i=>snapshot(d.frames.find(f=>f.tick===tick),i)))
   assert.deepEqual(stages.at(-1).map(p=>p.score),[r.candidate,r.v10,r.third])
   const milestones=r.roles.map(i=>[2,3,4,5].map(l=>d.players[i].milestones['rcl'+l]??null))
   runs.push({seed:r.seed,sha:r.sha,stages,milestones})
  }
 }
 const stages=ticks.map((tick,j)=>({tick,players:labels.map((label,i)=>({label,...avg(runs.map(r=>r.stages[j][i]))})),
 winsV10:runs.filter(r=>r.stages[j][0].score>r.stages[j][1].score).length,
 winsCounter:runs.filter(r=>r.stages[j][0].score>r.stages[j][2].score).length,
 clear:runs.filter(r=>5*r.stages[j][0].score>=6*r.stages[j][1].score).length}))
 const milestones=labels.map((label,i)=>({label,levels:[2,3,4,5].map((level,k)=>{
  const values=runs.map(r=>r.milestones[i][k]).filter(Number.isFinite).sort((a,b)=>a-b)
  return {level,count:values.length,median:values.length?(values[(values.length-1)>>1]+values[values.length>>1])/2:null}
 })}))
 const result={series,stages,milestones,maps:runs.map(r=>({seed:r.seed,sha:r.sha,points:r.stages.map(group=>group.map(p=>p.score))}))}
 fs.writeFileSync(path.join(__dirname,'metrics.json'),JSON.stringify(result,null,2)+'\n')
 const header=['seed','tick','strategy',...Object.keys(runs[0].stages[0][0])]
 const lines=runs.flatMap(r=>r.stages.flatMap((group,j)=>group.map((row,i)=>[r.seed,ticks[j],labels[i],...Object.values(row)])))
 fs.writeFileSync(path.join(__dirname,'matches.csv'),[header,...lines].map(a=>a.join(',')).join('\n')+'\n')
 console.table(series)
 console.table(stages.map(s=>[s.tick,...s.players.map(p=>p.score),s.winsV10,s.winsCounter,s.clear]))
 console.log(JSON.stringify(stages.at(-1).players),JSON.stringify(milestones))
}
main().catch(e=>{console.error(e);process.exitCode=1})
