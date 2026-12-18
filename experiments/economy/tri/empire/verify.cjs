'use strict'
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib')
const assert=require('node:assert/strict'),crypto=require('node:crypto')
const file=path.resolve(process.argv[2]),html=fs.readFileSync(file,'utf8')
const [metadata,...blocks]=html.split('application/octet-stream">')[1].split('</script>')[0].split('\n')
const r=JSON.parse(metadata),hash=crypto.createHash('sha256')
const entrants=require('./viewer.js')(r.players)
const {modules,world}=require('./world.cjs').prepare(r.seed)
const sha=t=>crypto.createHash('sha256').update(t).digest('hex')
assert.deepEqual(r.moduleHashes,modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,sha(v)]))))
assert.deepEqual(world.terrain,r.terrain)
assert.deepEqual(r.players.map(p=>p.policy),['conquer','economy','avoid'])
assert.equal(r.limit,70000)
assert.equal((r.gaps||[]).length,0)
const base=[0,0,200,45200,180200,585200,1800200,5445200]
const out=[['tick','player_id','player_color','policy','main_rcl','gcl','owned','settlements','local_spawns','alive','guards',
 'upgrade_points','harvest','outside_home','home_returns','spawn_cost','attack_damage','received_damage','controller_hits','city_harvest','city_upgrade','fields','v10_flow','v10_relays',
 ...r.rooms.map(n=>n+'_harvest'),...r.rooms.map(n=>n+'_damage'),...r.rooms.map(n=>n+'_rcl')]]
let prev,count=0,regular=0,done=0
const markers=r.players.map(()=>({})),maxFields=[0,0,0]
for(const z of blocks)for(const line of zlib.gunzipSync(Buffer.from(z,'base64')).toString().trim().split('\n')){
 const f=JSON.parse(line),t=f.tick
 if(!prev)assert.equal(t,1)
 else assert(t>prev.tick&&t-prev.tick<=50)
 if(t%50===0){regular++;assert.equal(t,50*regular)}
 assert.equal(f.rooms.length,9)
 assert.equal(f.scores.length,3)
 assert.equal(f.scores.reduce((a,b)=>a+b.damage,0),f.scores.reduce((a,b)=>a+b.wounds,0))
 for(const [i,s] of f.scores.entries()){
  const p=r.players[i],m=markers[i],home=p.room,city=f.rooms.filter(x=>x.city===i)
  assert.equal(f.rooms[home].city,i);assert.equal(f.rooms[home].rcl,s.rcl)
  assert.equal(t,s.tick);assert.equal(s.gcl,Math.floor(((s.upgrades+1)/1e6)**(1/2.4))+1)
  assert.equal(s.cities,city.length);assert(s.gcl>=s.cities)
  assert.equal(s.citySpawns,city.filter(a=>a.structures.some(v=>v[2]==='city'&&v[3]===i)).length)
  assert.equal(s.alive,f.rooms.reduce((a,b)=>a+b.dots.filter(v=>v[4]===i).length,0))
  assert.equal(s.guards,f.rooms.reduce((a,b)=>a+b.dots.filter(v=>v[4]===i&&v[0].startsWith('guard-')).length,0))
  assert.equal(s.remoteHarvest,s.byRoom.reduce((a,b)=>a+b,0))
  assert.equal(s.damage,s.skirmish.reduce((a,b)=>a+b,0))
  assert(s.cityHarvest<=s.remoteHarvest&&s.remoteHarvest<=s.harvested)
  assert.equal(s.upgrades-s.cityUpgrades,base[s.rcl]+s.progress)
  if(i>0)assert(!s.assaults&&!s.damage&&!s.armyCost)
  assert(s.fields<=(i===0?7:5))
  maxFields[i]=Math.max(maxFields[i],s.fields)
  if(prev)for(const key of ['harvested','upgrades','damage','wounds','remoteHarvest','returned','spent','cityBirths','flowMoves','relays'])
    assert(s[key]>=prev.scores[i][key],key+' @ '+t)
  for(const [k,v] of Object.entries({firstStrike:s.attacks,breach:s.assaults,gcl2:s.gcl>=2,second:s.cities>=2,
    online:s.citySpawns,localBirth:s.cityBirths,rcl5:s.rcl>=5,rcl6:s.rcl>=6}))if(v)m[k]??=t
  if(t%500===0||t===1||t===r.end)out.push([t,entrants[i].id,entrants[i].name,p.policy,s.rcl,s.gcl,s.cities,
    f.rooms.map((x,j)=>x.city===i&&j!==home?r.rooms[j]+'@'+x.rcl:null).filter(Boolean).join('|'),
    s.cityBirths,s.alive,s.guards,s.upgrades,s.harvested,s.remoteHarvest,s.returned,s.spent,s.damage,s.wounds,s.assaults,s.cityHarvest,s.cityUpgrades,s.fields,s.flowMoves,s.relays,
    ...s.byRoom.map((v,j)=>j===home?s.harvested-s.remoteHarvest:v),...s.skirmish,...f.rooms.map(x=>x.city===i?x.rcl:'')])
 }
 hash.update(JSON.stringify([t,f.scores,f.contest,f.rooms.map(x=>[x.sources,x.holder,x.dots.sort()])]))
 count++;prev=f
}
assert.equal(prev.tick,r.end)
assert.equal(r.frameCount,count)
assert.equal(regular,Math.floor(r.end/50))
for(const [i,p] of r.players.entries())for(const k of ['firstStrike','breach','gcl2','second','online','localBirth','rcl5','rcl6'])assert.equal(markers[i][k],p.milestones[k])
const digest=hash.digest('hex')
if(r.verified){assert.equal(digest,r.trace);assert.equal(r.end,r.limit)}
if(process.argv[3])fs.writeFileSync(process.argv[3],'\ufeff'+out.map(row=>row.join(',')).join('\r\n')+'\r\n')
console.log(JSON.stringify({end:r.end,finished:!!r.verified,count,digest,maxFields,markers,rows:out.length-1}))
