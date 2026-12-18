'use strict'
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const assert=require('node:assert/strict'),{createHash}=require('node:crypto')
const {gitHash,sha,moduleDigest}=require('../../v13/pack.cjs')
const {prepare}=require('./adapter.cjs')
const seed=11989,end=30000,variants=['single','expand'],names=['West','East','North']
const cumulative=[0,0,200,45200,180200,585200,1800200,5445200,16380200]
const integer=(n,label)=>assert(Number.isSafeInteger(n)&&n>=0,label+' must be a count, got '+n)
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const stock=s=>s.bank+s.stored+s.warehouse+s.cityBank+s.carried
const count=(a,where)=>a.filter(where).length
const sourceDir=v=>path.join(__dirname,'../runs/tri-'+v)
const name=(v,hash)=>seed+'-tri-'+v+'-'+hash.slice(0,10)+'.bin'
const roles=[/^rc/,/^rm/,/^[uw]/,/^c/,/^m/,/^q/,/^guard-/,/^settler-/,/^envoy-/]
function compact(r){
  for(const f of r.frames)for(const room of f.rooms)for(const d of room.dots){
    assert.equal(typeof d[0],'string')
    d[0]=roles.findIndex(re=>re.test(d[0]))+1
  }
  return r
}
// Rebuild the exact digest recorded after writing each NDJSON frame. Sorting
// must not change the drawing order in the compact replay.
function trace(frames){
  const h=createHash('sha256')
  for(const f of frames)h.update(JSON.stringify([f.tick,f.scores,f.contest,
    f.rooms.map(r=>[r.sources,r.holder,r.dots.slice().sort()])]))
  return h.digest('hex')
}
function readRaw(dir){
  const result=fs.readFileSync(path.join(dir,'result.json'))
  const data=fs.readFileSync(path.join(dir,'frames.ndjson'))
  const r=JSON.parse(result)
  r.frames=data.toString().trimEnd().split(/\r?\n/).map(line=>JSON.parse(line))
  assert.equal(r.trace,trace(r.frames),'Official run frame digest mismatch')
  r.sourceHash=createHash('sha256').update(result).update('\0').update(data).digest('hex')
  return compact(r)
}
function worldCheck(r,v){
  const g=prepare(v)
  assert.equal(r.seed,seed)
  assert.equal(r.variant,v)
  assert.equal(r.mode,'empire')
  assert.equal(r.version,'V15 triad')
  assert.equal(r.engine,'4.3.4')
  assert.equal(r.processor,'4.4.3')
  assert.equal(r.initialGcl,1000000)
  assert([1,2,3].includes(r.width))
  assert.equal(r.verified,true)
  assert.equal(r.gaps?.length||0,0)
  assert.match(r.trace,/^[a-f0-9]{64}$/)
  assert.match(r.sourceHash,/^[a-f0-9]{64}$/)
  for(const k of ['rooms','terrain','coords','controllers','exits'])assert.deepEqual(r[k],g.world[k],k)
  assert.equal(r.players.length,3)
  const homes=g.players.map((p,i)=>[names[i],p.order[0],p.spawn,p.targets])
  assert.deepEqual(r.players.map(p=>[p.name,p.room,p.spawn,p.targets]),homes)
  assert.deepEqual(r.players.map(p=>p.policy),g.players.map(p=>p.policy))
  assert.deepEqual(r.moduleHashes,g.modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,src])=>[k,sha(src)]))))
  const worldHash=sha(JSON.stringify([r.rooms,r.terrain,r.controllers,r.coords,r.exits,homes,r.initialGcl]))
  return {worldHash,moduleHash:moduleDigest(g.modules)}
}
function roomCounts(f,players){
  const account=players.map(()=>({alive:0,guards:0,carried:0,outside:0,stored:0,extensions:0,
    warehouse:0,cities:0,sites:0,citySpawns:0,cityBank:0,cityProgress:0}))
  for(const [j,room] of f.rooms.entries()){
    const owner=room.city
    assert([-1,0,1,2].includes(owner)&&[-1,0,1,2].includes(room.holder))
    assert.equal(room.sources.length,2)
    for(const n of room.sources)integer(n,'source energy')
    integer(room.rcl,'RCL');integer(room.progress,'controller progress')
    assert.equal(room.rcl>0,owner>=0)
    if(owner>=0){
      assert(room.rcl<=8)
      const a=account[owner]
      a.cities++
      if(j!==players[owner].room){
        a.cityProgress+=cumulative[room.rcl]+room.progress
        a.sites+=Number(room.structures.some(o=>o[2]==='spawnSite'))
        a.citySpawns+=Number(room.structures.some(o=>o[2]==='city'&&o[3]===owner))
      }
    }
    for(const [role,x,y,n,i] of room.dots){
      assert([0,1,2].includes(i))
      for(const v of [role,x,y,n])integer(v,'creep')
      assert(role<=9&&x<50&&y<50)
      account[i].alive++
      account[i].guards+=Number(role===7)
      account[i].carried+=n
      if(j!==players[i].room)account[i].outside++
    }
    for(const [x,y,k,i,n] of room.structures){
      integer(x,'structure x');integer(y,'structure y');assert(x<50&&y<50)
      if(!['storage','extension','city'].includes(k))continue
      assert([0,1,2].includes(i))
      integer(n,k)
      if(j!==players[i].room)account[i].cityBank+=n
      else if(k==='storage')account[i].warehouse+=n
      else {
        assert.equal(k,'extension')
        account[i].stored+=n
        account[i].extensions++
      }
    }
  }
  return account
}
const totals=['harvested','remoteHarvest','cityHarvest','upgrades','cityUpgrades','spent','expansionCost',
  'armyCost','returned','trips','build','repair','reserveTicks','reserveEvents','attacks','assaults',
  'damage','wounds','cityBirths']
function frameCheck(r,f,prior){
  const t=f.tick
  assert.equal(f.rooms.length,9);assert.equal(f.scores.length,3);assert.equal(f.contest.length,9)
  const account=roomCounts(f,r.players)
  assert.equal(sum(f.scores.map(s=>s.damage)),sum(f.scores.map(s=>s.wounds)),'Combat ledger T'+t)
  for(const [i,s] of f.scores.entries()){
    const {cityProgress,...actual}=account[i],p=r.players[i],home=f.rooms[p.room]
    for(const [k,n] of Object.entries(actual))assert.equal(s[k],n,p.name+' '+k+' T'+t)
    assert.equal(s.tick,t)
    assert.equal(home.city,i)
    assert.equal(home.rcl,s.rcl)
    assert.equal(home.progress,s.progress)
    assert.equal(s.gcl,Math.floor(((s.upgrades+r.initialGcl)/1e6)**(1/2.4))+1)
    assert(s.cities<=s.gcl)
    assert(s.cityUpgrades>=cityProgress)
    const prev=prior?.scores[i]
    for(const k of [...totals,'citySpent','cityBuild']){
      // The observer creates optional city counters on their first event.
      const n=(k==='citySpent'||k==='cityBuild')?(s[k]??0):s[k]
      integer(n,k)
      assert(n>=(prev?.[k]??0),p.name+' decreasing '+k+' T'+t)
    }
    integer(s.bank,'Spawn energy')
    assert(s.bank<=300&&s.reserveTicks<=t)
    assert.equal(s.citySpent??0,300*s.cityBirths)
    assert((s.citySpent??0)<=s.expansionCost&&s.expansionCost+s.armyCost<=s.spent)
    assert((s.cityBuild??0)<=s.build)
    for(const key of ['byRoom','skirmish']){
      assert.equal(s[key].length,9)
      for(const [j,n] of s[key].entries()){
        integer(n,key);assert(n>=(prev?.[key][j]??0))
      }
    }
    assert.equal(s.byRoom[p.room],0)
    assert.equal(sum(s.byRoom),s.remoteHarvest)
    assert(s.cityHarvest<=s.remoteHarvest&&s.remoteHarvest<=s.harvested)
    assert.equal(sum(s.skirmish),s.damage)
    if(i!==0)assert.equal(s.damage+s.attacks+s.assaults+s.armyCost+s.guards,0)
    if(i===1){
      assert([0,4,8,12].includes(s.mask))
      assert.equal(s.fields,Number(!!(s.mask&4))+Number(!!(s.mask&8)))
      if(s.alert)assert.equal(s.mask,0)
      if(r.variant==='single'){
        assert.equal(s.cities,1)
        assert.equal(s.expansionCost+s.cityUpgrades+s.cityHarvest+s.cityBirths,0)
      }
    }
    // A downgrade removes part of the room's progress, never the player's
    // accumulated GCL. The empire harness records totals rather than loss.
    const lost=x=>x.upgrades-x.cityUpgrades-cumulative[x.rcl]-x.progress
    const newLoss=lost(s)-(prev?lost(prev):0)
    assert(newLoss>=0,p.name+' invalid controller ledger T'+t)
    if(prev&&prev.rcl>s.rcl){
      assert.equal(prev.rcl,s.rcl+1)
      const threshold=cumulative[prev.rcl]-cumulative[s.rcl]
      assert.equal(newLoss,threshold-Math.round(.9*threshold))
    }else if(newLoss)assert.equal(newLoss,20,'Unobserved RCL loss T'+t)
  }
}
function checkFrames(r,limit=end){
  assert.equal(r.limit,limit);assert.equal(r.end,limit)
  assert.equal(r.frameCount,r.frames.length)
  assert.equal(r.frames[0].tick,1)
  const ticks=new Set()
  let prev
  for(const f of r.frames){
    integer(f.tick,'tick')
    assert(f.tick>(prev?.tick||0)&&f.tick<=limit)
    frameCheck(r,f,prev)
    ticks.add(f.tick)
    prev=f
  }
  assert.equal(prev.tick,limit)
  assert.deepEqual(prev.contest,r.contest)
  for(let t=50;t<=limit;t+=50)assert(ticks.has(t),'Missing T'+t)
  for(const [i,p] of r.players.entries()){
    const last=prev.scores[i]
    // The frame supplements the stats object with the dispatcher's current
    // field count. The raw result retains a placeholder of zero for fields.
    for(const [k,value] of Object.entries(p.stats))
      if(k!=='fields')assert.deepEqual(value,last[k],p.name+' final '+k)
    for(const k of totals)assert.equal(p.stats[k],last[k])
    const first=(k,test)=>assert.equal(p.milestones[k],r.frames.find(f=>test(f.scores[i],f))?.tick,p.name+' '+k)
    for(let n=2;n<=8;n++)first('rcl'+n,s=>s.rcl>=n)
    first('gcl2',s=>s.gcl>=2)
    first('second',s=>s.cities>1)
    first('online',s=>s.citySpawns>0)
    first('localBirth',s=>s.cityBirths>0)
    first('firstStrike',s=>s.attacks>0)
    first('breach',s=>s.assaults>0)
    first('firstReturn',s=>s.trips>0)
    first('reserved',s=>s.reserveTicks>0)
    for(const j of p.targets){
      first('claim'+j,(_,f)=>f.rooms[j].city===i)
      first('online'+j,(_,f)=>f.rooms[j].city===i&&f.rooms[j].structures.some(o=>o[2]==='city'&&o[3]===i))
    }
    const m=p.milestones
    for(const value of Object.values(m))assert(ticks.has(value),'Missing event frame T'+value)
    if(m.localBirth)assert(m.online<=m.localBirth)
    if(m.online)assert(m.second<=m.online)
  }
}
function summary(r,i){
  const p=r.players[i],m=p.milestones,f=r.frames.at(-1),s=f.scores[i]
  const j=p.targets.find(j=>m.second&&m['claim'+j]===m.second)
  const city=j!=null&&f.rooms[j].city===i?f.rooms[j]:null
  return {player:p.name,policy:p.policy,home:r.rooms[p.room],rcl:s.rcl,gcl:s.gcl,
    rcl5:m.rcl5??null,claim:m.second??null,online:m.online??null,localBirth:m.localBirth??null,
    cityRoom:r.rooms[j]??null,cityRcl:city?.rcl??null,cityBirths:s.cityBirths,citySpawns:s.citySpawns,
    up30:s.upgrades,mainUp:s.upgrades-s.cityUpgrades,cityUp:s.cityUpgrades,cityHarvest:s.cityHarvest,
    stock30:stock(s),warehouse:s.warehouse,cityBank:s.cityBank,carried:s.carried,
    harvested:s.harvested,remoteHarvest:s.remoteHarvest,spent:s.spent,citySpent:s.citySpent??0,
    expansionCost:s.expansionCost,cityBuild:s.cityBuild??0,armyCost:s.armyCost,
    damage:s.damage,wounds:s.wounds,returned:s.returned,cities:s.cities,alert:s.alert??null}
}
function rows(r){
  const out=[]
  for(const f of r.frames)if(f.tick%500===0){
    for(const [i,s] of f.scores.entries()){
      const p=r.players[i],colony=f.rooms.findIndex((room,j)=>room.city===i&&j!==p.room)
      const row={seed:r.seed,variant:r.variant,tick:f.tick,player:p.name,policy:p.policy,home:r.rooms[p.room],
        rcl:s.rcl,progress:s.progress,gcl:s.gcl,cities:s.cities,cityRoom:r.rooms[colony]??null,
        cityRcl:f.rooms[colony]?.rcl??null,citySpawns:s.citySpawns,sites:s.sites,
        alive:s.alive,outside:s.outside,fields:s.fields,guards:s.guards,
        stock:stock(s),bank:s.bank,stored:s.stored,warehouse:s.warehouse,cityBank:s.cityBank,carried:s.carried,
        mainUp:s.upgrades-s.cityUpgrades,homeHarvest:s.harvested-s.remoteHarvest,
        citySpent:s.citySpent??0,cityBuild:s.cityBuild??0,alert:s.alert??null,phase:s.phase??null}
      for(const k of totals)row[k]=s[k]
      out.push(row)
    }
  }
  return out
}
function validate(r,v){
  const meta=worldCheck(r,v)
  checkFrames(r)
  return {...meta,sourceHash:r.sourceHash,trace:r.trace,width:r.width,end:r.end,summary:names.map((_,i)=>summary(r,i))}
}
function build(dir,verify=false,raw=false){
  const dest=f=>path.join(dir,f)
  if(!verify)fs.mkdirSync(dir,{recursive:true})
  const saved=verify?JSON.parse(fs.readFileSync(dest('tri.json'))):null
  const group={},ledger=[]
  for(const v of variants){
    let r,bin
    if(verify){
      const entry=saved[seed][v]
      assert.match(entry.hash,/^[a-f0-9]{40}$/)
      assert.equal(entry.path,name(v,entry.hash))
      bin=fs.readFileSync(dest(entry.path))
      assert.equal(gitHash(bin),entry.hash)
      r=JSON.parse(z.gunzipSync(bin))
      if(raw)assert.deepEqual(r,readRaw(sourceDir(v)))
    }else{
      r=readRaw(sourceDir(v))
      bin=z.gzipSync(JSON.stringify(r),{level:8})
    }
    const meta=validate(r,v),hash=gitHash(bin),file=name(v,hash)
    if(!verify&&!fs.existsSync(dest(file)))fs.writeFileSync(dest(file),bin,{flag:'wx'})
    assert.equal(gitHash(fs.readFileSync(dest(file))),hash)
    group[v]={...meta,path:file,size:bin.length,hash}
    ledger.push(...rows(r))
  }
  assert.equal(group.single.worldHash,group.expand.worldHash)
  assert.equal(group.single.width,group.expand.width)
  assert.notEqual(group.single.moduleHash,group.expand.moduleHash)
  assert.equal(ledger.length,360)
  const outputs={'tri.json':JSON.stringify({[seed]:group},null,2)+'\n',
    'tri.csv':[Object.keys(ledger[0]).join(','),...ledger.map(row=>Object.values(row).join(','))].join('\n')+'\n'}
  for(const [file,data] of Object.entries(outputs)){
    if(verify)assert.equal(fs.readFileSync(dest(file),'utf8').replaceAll('\r\n','\n'),data)
    else fs.writeFileSync(dest(file),data)
  }
  console.log(verify?'Verified':'Built',seed,ledger.length,'samples')
}
if(require.main===module)build(path.resolve(process.argv[2]),process.argv.includes('--verify'),process.argv.includes('--raw'))
module.exports={compact,stock,summary,rows,trace,readRaw,worldCheck,frameCheck,checkFrames,validate,build}
