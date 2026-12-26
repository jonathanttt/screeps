'use strict'
const assert=require('node:assert/strict')
const P=require('../../p/match.cjs'),O=require('../../o/match.cjs')
const {hash}=P
const frozen=require('../../v22/protocol.json')
const labels=['O','P','V22']
function validate(challenger,champion){
  for(const v of [challenger,champion]){
    assert(/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(v),'invalid name')
    assert(!['V10','Counter','counter'].includes(v),'reserved player')
  }
  assert.notEqual(challenger,champion)
}
function key(a,b,leg){
  validate(a,b)
  assert(leg===0||leg===1)
  return a+'-vs-'+b+'-leg'+leg
}
function inspect(m,home){
  // The arena username identifies a physical seat, never a policy. Inherited
  // V21.A strings in diagnostic logs are not part of player comparisons.
  assert(m.localSight&&!m.plan)
  for(const [k,s] of Object.entries(m)){
    assert.equal(typeof s,'string',k)
    assert(!/\b(?:West|East|North|V10)\b/.test(s),'seat-specific code in '+k)
    for(const r of s.match(/[WE]\d+[NS]\d+/g)||[])assert.equal(r,home,k+' contains another room')
  }
  return hash(Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(home,'*')])))
}
function match(seed,rotation,leg,challenger,champion){
  assert(Number.isSafeInteger(seed)&&seed>0&&[0,1,2].includes(rotation))
  const variant=key(challenger,champion,leg)
  const r=P.match(seed,rotation,'P')
  const counter=r.players.findIndex(p=>p.version==='V18.C')
  const pair=[r.candidate,r.players.findIndex(p=>p.version==='V10')]
  if(leg===1)pair.reverse()
  const roles=[...pair,counter]
  assert.deepEqual(roles.slice().sort(),[0,1,2])
  const versions=[challenger,champion,'Counter+']
  // Each competitor gets exactly the same home-bound P or O build that
  // would have occupied the candidate seat at the equivalent rotation.
  for(const [j,v] of [challenger,champion].entries()){
    const seat=roles[j],rot=(4-seat)%3
    const q=v==='O'?O.match(seed,rot,'O'):P.match(seed,rot,'P')
    assert.equal(q.candidate,seat)
    assert.deepEqual(q.world.terrain,r.world.terrain)
    assert.equal(q.players[seat].room,r.players[seat].room)
    assert.deepEqual(q.players[seat].spawn,r.players[seat].spawn)
    let modules=q.modules[seat]
    if(v==='V22')modules=require('../../v22/bot.cjs').apply(modules)
    else if(!labels.includes(v))modules=require('../challenger.cjs').apply(modules,v)
    r.modules[seat]=modules
    r.players[seat]=q.players[seat]
  }
  const ref=frozen.maps.find(x=>x.seed===seed&&x.rotation===rotation)
  if(ref){
    assert.equal(hash(r.world.terrain),ref.terrain)
    assert.deepEqual(r.players.map(p=>[p.room,p.spawn]),ref.starts.map(([,room,spawn])=>[room,spawn]))
  }
  const normalized=[]
  for(const [j,i] of roles.entries()){
    const p=r.players[i]
    p.version=versions[j]
    p.hash=hash(r.modules[i])
    p.role=['challenger','champion','counter'][j]
    normalized.push(inspect(r.modules[i],r.world.rooms[p.room]))
    if(ref&&j===2)assert.equal(p.hash,ref.programs.P[i])
    if(ref&&i===(4-rotation)%3&&labels.includes(p.version))assert.equal(p.hash,ref.programs[p.version][i])
  }
  assert.notEqual(normalized[0],normalized[1],'identical strategy programs')
  r.candidate=roles[0]
  r.remoteHash=hash(r.modules[r.candidate])
  r.league={variant,leg,roles,versions,normalized}
  assert.equal(r.pressure,false)
  return r
}
function verifyPair(a,b){
  assert.equal(a.seed,b.seed)
  assert.equal(a.rotation,b.rotation)
  assert.deepEqual(a.terrain,b.terrain)
  assert.deepEqual(a.players.map(p=>[p.room,p.spawn]),b.players.map(p=>[p.room,p.spawn]))
  assert.deepEqual(a.league.versions,b.league.versions)
  assert.deepEqual(a.league.normalized,b.league.normalized,'policies changed between legs')
  const [x,y,z]=a.league.roles
  assert.deepEqual([a.league.leg,b.league.leg],[0,1])
  assert.deepEqual(b.league.roles,[y,x,z])
  assert.equal(a.players[z].hash,b.players[z].hash)
}
module.exports={match,key,verifyPair,hash}
