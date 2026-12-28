'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {roster,plan,policy,summarize}=require('./lease.cjs')
const {gaps}=require('./coverage.cjs')
const {renew,runway,dig,truck}=policy()
const room={name:'W1N1',controller:{}}
const info={ctrl:{cost:40},back:4100,paid:2100,last:920,seen:1000,reserved:1}
function unit(role,ttl=920,power=5){
  return {memory:{role},room,ticksToLive:ttl,getActiveBodyparts:()=>power,pos:{isNearTo:()=>true}}
}
function line(work=5){
  return {d:{cycle:80,miners:1},crew:[unit('rm',920,work),...Array.from({length:4},()=>unit('rc'))]}
}
test('the banked tick and the remaining life of an active reserver are independent',()=>{
  const c=unit('rv',480),f=(a=c,s=info,p=0)=>runway(s,[a],room,1000,p)
  assert.equal(f(),460)
  assert.equal(info.reserved,1)
  assert.equal(f(c,info,1),0)
  for(const state of [{foreign:true},{seen:999},{reserved:0}])assert.equal(f(c,{...info,...state}),0)
  for(const unit of [{spawning:true},{getActiveBodyparts:()=>0},{memory:{role:'rv',withdrawn:true}},{pos:{isNearTo:()=>false}}])
    assert.equal(f({...c,...unit}),0)
})
test('only profitable surviving capacity can support an early renewal, including shared rooms',()=>{
  const a=unit('rv',80)
  const f=(ls=[line()],team=[a],i=info,p=0)=>renew(i,team,room,ls,1000,p,0)
  assert(f().gain>0)
  assert(!f([line(3)]))
  assert(f([line(3),line(3)]).gain>0)
  assert(!f([line()], [unit('rv',180)]))
  assert(!f([line()], [a,unit('rv',500)]))
  assert(!f([line()], [a,{...unit('rv'),spawning:true}]))
  assert(!f([line()], [a],info,1))
  assert(!f([line()], [a],{...info,brake:1010}))
  const b=line()
  b.crew[0].ticksToLive=95
  assert(!f([b]))
  const c=line()
  c.crew.slice(1).forEach(x=>x.ticksToLive=115)
  assert(!f([c]))
})
test('extra miners and trucks need full productive cycles and real spare demand',()=>{
  const d={work:5,miners:1,capacity:400,cycle:80}
  assert(truck(d,7,480,30))
  assert(!truck({...d,capacity:800},7,480,30))
  assert(!truck(d,7,1,30))
  assert(!truck({...d,contested:true},7,480,30))
  assert(dig({...d,capacity:800},480,{cost:30}))
  assert(!dig(d,480,{cost:30}))
  assert(!dig({...d,capacity:800},1,{cost:30}))
})
test('frozen control, new hashes, all phases compile and no candidate wins on untriggered orders',()=>{
  const jobs=plan()
  assert.deepEqual(jobs,require('./lease-lock.json'))
  for(const {m}of Object.values(roster()))for(const key of ['u18remote','he_u18remote','lease'])if(m[key])new Function(m[key])
  const rows=jobs.flatMap(j=>j.versions.map((version,k)=>({version,seed:j.seed,seat:j.roles[k],growth:1+k,tail:1+k,
    survival:0,delivered:1,upgrades:1,leaseAudit:{}})))
  assert.deepEqual(summarize(rows).repeat,[])
  for(const r of rows)r.leaseAudit={renewPaid:1,truckPaid:1}
  assert.deepEqual(summarize(rows).repeat,['Renew','Horizon','Lease'])
})
test('coverage excludes outages without a full follow-up and groups a continuous outage once',()=>{
  const frames=Array.from({length:19},(_,k)=>({tick:k*50||1,holders:[k<3||k===6?0:-1],
    creeps:k<3?[[0,0,4,5,'rv']]:[],scores:[{rooms:{R:k*500},remoteHarvest:k*500}],
    switchI:{league:[{parts:{}}]}}))
  const a=gaps({frames,rooms:['R'],controllers:[[5,5]],players:[{version:'A'}]},0)
  assert.deepEqual([a.breaks,a.returned,a.single,a.unattended],[1,1,2,1])
})
