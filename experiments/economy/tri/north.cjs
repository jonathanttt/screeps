'use strict'
const fs=require('fs'),path=require('path'),assert=require('assert/strict')
const id=process.argv[2]
assert(/^[a-z0-9-]+$/.test(id))
const root=path.join(__dirname,'runs',id)
const race=JSON.parse(fs.readFileSync(path.join(root,'result.json')))
const frames=fs.readFileSync(path.join(root,'frames.ndjson'),'utf8').trimEnd().split('\n').map(JSON.parse)
const p=require('./world.cjs').prepare(11989,race.mode).players
const facts=[]
for(const [i,player] of race.players.entries()){
 const units=(f,j=1)=>f.rooms[j].dots.filter(d=>d[4]===i)
 const seen=frames.filter(f=>units(f).length)
 const dispatched=frames.filter(f=>f.scores[i].targets.includes(1))
 const miners=seen.filter(f=>units(f).some(d=>/^rm[23]-/.test(d[0])))
 const scout=seen.filter(f=>units(f).some(d=>/^s-/.test(d[0])))
 const roles=[...new Set(seen.flatMap(f=>units(f).map(d=>d[0].split('-')[0])))]
 const plan=p[i]
 const routes=plan.costs.slice(2,-1).map((c,k)=>[plan.rooms[(k+2)>>1],k%2,c])
 const trace=[]
 let last=''
 for(const f of frames){
   const key=f.scores[i].targets.map(k=>race.rooms[k]).join(' ')
   if(key!==last&&f.tick<=4700){trace.push([f.tick,key]);last=key}
 }
 const end=race.end,start=Math.max(1,end-10000)
 const from=frames.find(f=>f.tick===start)?.scores[i]
 const s=player.stats
 const recent=frames.filter(f=>f.tick>=start)
 facts.push({player:player.name,policy:player.policy,firstVisit:seen[0]?.tick,firstScout:scout[0]?.tick,firstMiner:miners[0]?.tick,activeFrames:dispatched.length,brief:dispatched.length<10?dispatched.map(f=>[f.tick,f.rooms[1].holder]):null,firstAssignment:dispatched[0]?.tick,
   roles,trace,routes:routes.sort((a,b)=>a[2]-b[2]).slice(0,6),north:plan.costs.slice(2,4),firstClaim:player.milestones.reserved,rcl5:player.milestones.rcl5,stats:[s.upgrades,s.harvested,s.remoteHarvest,s.returned,s.spent,s.byRoom[1]],
   recent:[s.byRoom[1]-from.byRoom[1],s.remoteHarvest-from.remoteHarvest,s.returned-from.returned,s.upgrades-from.upgrades],
   recentClaim:recent.filter(f=>f.rooms[1].holder===i).length,observations:recent.length,
   recentAssignments:recent.filter(f=>f.scores[i].targets.includes(1)).length,
   waves:[1000,2000,4000,5000,7000].map(t=>frames.find(f=>f.tick===t)?.scores[i]).map(s=>s&&[s.upgrades,s.returned,s.byRoom[1],s.spent])})
}
console.log(JSON.stringify(facts))
