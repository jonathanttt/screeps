'use strict'
// Offline single-spawn scheduling counterfactual. No engine or action execution.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const C=require('@screeps/common/lib/constants')
const {board,makePlan}=require('../v9/grid.cjs')
const start=10000,end=30000
const defaultFile=path.join(__dirname,'../v10/runs/both/results/41019-open.json')
function decode(name,plan){
  const split=name.lastIndexOf('-'),key=name.slice(0,split),at=Number(name.slice(split+1))
  const [,role,field,slot]=/^(rm|rc|m|c|u|w|v|s|b|d)(\d)?(?:-(.+))?$/.exec(key)
  const core=['m','rm','c','rc','u','w'].includes(role)
  const light=role==='c'&&slot==='0'&&at<100
  const body=({s:'M',v:'VM',d:'WCCMM',rc:'CCCMMM',c:light?'CM':'CCCMMM',rm:slot==='1'?'WCCM':'WWCM'})[role]||'WWCM'
  const cost=[...body].reduce((s,k)=>s+C.BODYPART_COST[({W:'work',M:'move',C:'carry',V:'claim'})[k]],0)
  const duration=body.length*C.CREEP_SPAWN_TIME
  const travel=core?plan.steps['wu'.includes(role)?4:+field]:0
  const priority=({rm:0,m:1,rc:2,c:3,w:4,u:4})[role]
  return {key,role,field,at,core,cost,duration,travel,priority}
}
function load(file=defaultFile){
  const r=JSON.parse(fs.readFileSync(file,'utf8'))
  assert.equal(r.seed,41019);assert.equal(r.mode,'open')
  assert.ok(r.end>=end+C.CREEP_SPAWN_TIME*6+50)
  const map=board(r.seed)
  return r.players.map((p,i)=>{
    const plan=makePlan(map,i,'open'),names=new Set()
    for(const frame of r.frames)for(const room of frame.rooms)
      for(const dot of room.dots)if(dot[4]===i)names.add(dot[0])
    const jobs=Array.from(names,n=>decode(n,plan)).sort((a,b)=>a.at-b.at)
    const spent=t=>r.frames.find(f=>f.tick===t).scores[i].spent
    const observed=jobs.filter(j=>j.at>=start&&j.at<end).reduce((s,j)=>s+j.cost,0)
    assert.equal(observed,spent(end)-spent(start),'incomplete spawn sample, wrong version, or boundary mismatch')
    return {side:p.name,jobs,observed}
  })
}
const policies={observed:null,after:()=>0,early:()=>75,matched:j=>j.duration+j.travel,
  buffer15:j=>j.duration+j.travel+15,stagger:j=>j.duration+j.travel+({rm:18,m:12,rc:6,c:3,u:0,w:0})[j.role]}
function simulate(input,policy){
  const {jobs}=input
  const lead=policies[policy]
  assert.ok(Object.hasOwn(policies,policy))
  if(!lead)return jobs.filter(j=>j.at<end)
  const prior=jobs.filter(j=>j.at<start)
  const fixed=jobs.filter(j=>!j.core&&j.at>=start&&j.at<end)
  const active=new Map(prior.filter(j=>j.core).map(j=>[j.key,j]))
  const result=prior.concat(fixed)
  let now=Math.max(start,...prior.map(j=>j.at+j.duration)),next=0
  const death=j=>j.at+j.duration+C.CREEP_LIFE_TIME
  const release=j=>death(j)-lead(j)
  while(now<end){
    const slots=[...active.values()]
    now=Math.max(now,Math.min(...slots.map(release)))
    if(now>=end)break
    while(next<fixed.length&&fixed[next].at+fixed[next].duration<=now)next++
    const block=fixed[next]
    const queue=slots.filter(j=>release(j)<=now)
    queue.sort((a,b)=>policy==='stagger'?
      release(a)-release(b)||a.priority-b.priority:death(a)-death(b))
    const old=queue.find(j=>!block||now+j.duration<=block.at)
    if(!old){now=block.at+block.duration;continue}
    const job={...old,at:now}
    active.set(job.key,job);result.push(job)
    now+=job.duration
  }
  return result.sort((a,b)=>a.at-b.at)
}
function summarize(input,policy){
  const all=simulate(input,policy)
  const jobs=all.filter(j=>j.at>=start&&j.at<end&&j.core)
  const slot=new Map()
  for(const j of all)if(j.core){
    if(!slot.has(j.key))slot.set(j.key,[])
    slot.get(j.key).push(j)
  }
  const T=end-start,diff=new Int16Array(T+1)
  let idle=0,overlap=0,longest=0
  for(const series of slot.values()){
    let prev=start
    for(const j of series){
      const from=j.at+j.duration+j.travel,to=j.at+j.duration+C.CREEP_LIFE_TIME
      if(to<=start||from>=end)continue
      const a=Math.max(start,from),b=Math.min(end,to)
      if(a>prev){
        diff[prev-start]++;diff[a-start]--
        idle+=a-prev;longest=Math.max(longest,a-prev)
      }else overlap+=prev-a
      prev=Math.max(prev,b)
    }
    if(prev<end){diff[prev-start]++;idle+=end-prev;longest=Math.max(longest,end-prev)}
  }
  let n=0,peak=0,squares=0
  for(let t=0;t<T;t++){n+=diff[t];peak=Math.max(peak,n);squares+=n*n}
  const sd=Math.sqrt(Math.max(0,squares/T-(idle/T)**2))
  return {side:input.side,policy,slots:slot.size,count:jobs.length,
    cost:jobs.reduce((n,j)=>n+j.cost,0),idle,overlap,longest,peak,sd:+sd.toFixed(3)}
}
function compare(file){return load(file).flatMap(input=>Object.keys(policies).map(p=>summarize(input,p)))}
module.exports={load,simulate,summarize,compare,policies,start,end}
if(require.main===module)console.table(compare(process.argv[2]))
