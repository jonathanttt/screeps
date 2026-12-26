'use strict'
// node p/pages.cjs --fixture | --preview | --final
// The O fixture is for rendering tests only. Publication requires 10 audited P matches.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const crypto=require('node:crypto'),zlib=require('node:zlib')
const {describe:describeN,scores}=require('../n/pages.cjs')
const hash=buf=>crypto.createHash('sha256').update(buf).digest('hex')
const here=name=>path.resolve(__dirname,name)
const site=here('../../../../pages-frontier')
function paired(d,record,ref,base){
 assert.equal(record.terrain,ref.terrain)
 assert.deepEqual(record.starts,ref.starts)
 assert.equal(record.rotation,ref.rotation)
 assert.equal(d.seed,base.seed)
 assert.equal(d.engine,base.engine)
 assert.equal(base.variant,'O')
 assert.equal(d.frames.length,base.frames.length)
 const i=d.players.findIndex(p=>p.version==='V21.A')
 for(const [j,p] of d.players.entries()){
  assert.equal(base.players[j].hash,ref.programs[j])
  if(i!==j)assert.equal(p.hash,ref.programs[j],'opponent changed')
 }
 // The N extractor uses n* as the candidate prefix shared by the analysis scripts.
 const {row:b}=describeN(base,ref)
 const out=describeN(d,record)
 const last=d.frames.at(-1).switchI.n
 const first=test=>d.frames.find(f=>test(f.switchI.n))?.tick??null
 const lanes=d.frames.flatMap(f=>f.fleetD)
 const pkg=last.package||{},infra=last.infra||{}
 const execution={}
 for(const key of ['reservers','reserveActions','bigMiners','trucks','extraTrucks','roads','roadEnergy','escorts','escortCost','homeRoads','homeRoadEnergy']){
  const value=d.pStats[key]
  assert(Number.isInteger(value)&&value>=0,key)
  assert.equal(last.executed[key],value,key+' final frame')
  execution[key]=value
 }
 // One original Spawn per player. Through RCL 6 each built Extension adds 50.
 const cap=f=>300+(f.scores[i].rcl>=8?200:f.scores[i].rcl===7?100:50)*
  f.structures.filter(([room,,,kind,seat])=>room===d.players[i].room&&kind==='extension'&&seat===i).length
 const observed=new Map()
 for(const frame of d.frames){
  const road=frame.switchI.n.infra?.lastRoad
  if(road&&Number.isInteger(road.at)&&d.rooms.includes(road.room)&&!observed.has(road.at)){
   observed.set(road.at,d.frames.find(f=>f.tick>=road.at&&f.structures.some(([room,x,y,type])=>
     d.rooms[room]===road.room&&x===road.x&&y===road.y&&type==='road'))?.tick||null)
  }
 }
 const built=[...observed.values()].filter(Boolean)
 const delta={
  pkgSitesObserved:observed.size,pkgRoadsObserved:built.length,firstRoadObserved:built.length?Math.min(...built):null,
  first650:d.frames.find(f=>cap(f)>=650)?.tick??null,
  capacityAt8000:cap(d.frames.find(f=>f.tick===8000)),
  capacityFinal:cap(d.frames.at(-1)),
  firstReserveBid:first(n=>n.package?.plan?.rv>0),
  firstMinerBid:first(n=>n.package?.plan?.rm>0),
  firstCarBid:first(n=>n.package?.plan?.rc>0),
  ...execution,
  pkgStarted:pkg.started||0,pkgPaid:pkg.paid||0,pkgRv:pkg.rv||0,pkgRm:pkg.rm||0,pkgRc:pkg.rc||0,pkgControlled:pkg.controlled||0,
  pkgRoadSites:infra.roadSites||0,pkgEscortSpend:infra.escortSpend||0,pkgEscortCount:infra.escortCount||0,
  firstPlan:first(n=>n.package?.plan),firstPackage:first(n=>n.package?.started>0),
  firstReserveAction:first(n=>n.executed?.reserveActions>0),firstBigMiner:first(n=>n.executed?.bigMiners>0),
  firstExtraTruck:first(n=>n.executed?.extraTrucks>0),firstRoad:first(n=>n.executed?.roads>0),firstEscort:first(n=>n.executed?.escorts>0),
  firstRoadSite:first(n=>n.infra?.roadSites>0),firstPackageEscort:first(n=>n.infra?.escortCount>0),firstReserver:first(n=>n.executed?.reservers>0),
  sampledLanes:lanes.length,
  reserveCapacity:lanes.filter(l=>l.work>3&&l.capacity>5*l.cycle).length,
  baseScore:b.candidate,baseV10:b.v10,baseThird:b.third,baseMarginPct:b.marginPct,baseCounterGap:b.vsCounterPlus,
  basePaid:b.paid,baseBack:b.back,baseSurplus:b.surplus,baseSpawn:b.nSpawn,baseMilitary:b.nMilitary,
  baseCenterPaid:b.centerPaid,baseCenterBack:b.centerBack,baseUpgrades:b.nUpgrades,basePassed:b.passed,
  scoreDelta:out.row.candidate-b.candidate,
  firstSeen:first(n=>n.seen>0),firstStop:first(n=>n.stops>0),firstShift:first(n=>n.redirects>0),
  stops:last.stops,redirects:last.redirects,shifted:last.shifted
 }
 for(const key of ['stops','redirects','shifted'])assert(Number.isInteger(delta[key])&&delta[key]>=0,key)
 assert.equal(delta.stops>0,!!delta.firstStop)
 assert.equal(delta.redirects>0,!!delta.firstShift)
 const baseCurve=base.frames.map((f,index)=>{
   assert.equal(f.tick,d.frames[index].tick)
   return scores(base,f)[0]
 })
 assert.equal(baseCurve.at(-1),b.candidate)
 Object.assign(out.round,delta,{baseCurve})
 Object.assign(out.row,delta)
 return out
}
function fixtureOnly(d){
 // Synthetic decisions for UI testing, never written to the public worktree.
 for(const f of d.frames){
  const n=f.switchI.n,t=f.tick
  const step=t0=>+(t>=t0)
  const offer=t>=5500&&t<5850&&d.seed!==896609447
  const rv=d.seed===896609447?0:step(5550),rm=rv*step(5600),rc=rm*step(5700)
  const joined=rc*step(5750)
  n.package={started:rv,paid:rv*650+rm*650+rc*700,rv,rm,rc,controlled:rv*Math.min(380,Math.max(0,t-5680)),
   plan:offer?{room:'W2N2',at:t-10,gain:390,cost:2450,horizon:420,rv:650,rm:650,rc:700,road:50,escort:400,next:!rv?'rv':!rm?'rm':!rc?'rc':null}:null}
  n.infra={roadSites:joined,escortSpend:joined*400,escortCount:joined}
  n.executed={reservers:rv,reserveActions:rv*Math.min(380,Math.max(0,t-5680)),bigMiners:rm,trucks:step(900)+rc,extraTrucks:rc,
    roads:joined*step(6000),roadEnergy:joined*step(6000)*50,escorts:step(2500)+joined,escortCost:400*(step(2500)+joined),
    homeRoads:step(3100),homeRoadEnergy:step(3100)*50}
 }
 d.pStats=d.frames.at(-1).switchI.n.executed
}
function build(mode){
 assert(['--final','--preview','--fixture'].includes(mode),'use --fixture / --preview / --final')
 const final=mode==='--final',fixture=mode==='--fixture'
 const family=fixture?'O':'P',source=fixture?here('../o'):__dirname
 const protocol=JSON.parse(fs.readFileSync(path.join(source,'protocol.json'),'utf8'))
 const records=fixture?protocol.maps.slice(0,3):protocol.maps
 const scratch=here('scratch/'+(fixture?'fixture':'preview')+'/screeps')
 const prior=JSON.parse(fs.readFileSync(path.join(site,'v21o/manifest.json'),'utf8'))
 const ref=JSON.parse(fs.readFileSync(path.join(site,'v21o/protocol.json'),'utf8'))
 assert.equal(prior.fixture,false)
 assert.equal(prior.matches.length,10)
 assert.deepEqual(ref.maps.map(m=>m.seed),protocol.maps.map(m=>m.seed))
 const dir=path.join(final?site:scratch,'v21p')
 const matches=[],csv=[]
 if(!fixture){
  assert.equal(records.length,10)
  assert.equal(new Set(records.map(r=>r.seed)).size,10)
 }
 assert.equal(protocol.ticks,20000)
 fs.mkdirSync(dir,{recursive:true})
 for(const record of records){
  const {seed,rotation}=record
  const id=[family,seed,rotation,protocol.ticks].join('-')
  const rowO=prior.matches.find(p=>p.seed===seed)
  const packed=fs.readFileSync(path.join(site,'v21o',rowO.file))
  assert.equal(hash(packed),rowO.sha)
  const base=JSON.parse(zlib.gunzipSync(packed))
  const filename=path.join(source,'results',id+'.json')
  if(!fixture&&!fs.existsSync(filename)){assert(!final,'missing '+id);continue}
  const d=fixture?structuredClone(base):JSON.parse(fs.readFileSync(filename,'utf8'))
  assert.equal(d.limit,20000)
  assert.equal(d.frames.length,401)
  assert.equal(d.frames[0].tick,1)
  assert(d.frames.every((f,j)=>f.tick===(j*50||1)))
  assert.equal(d.seed,seed);assert.equal(d.rotation,rotation)
  assert.deepEqual(d.players.map(p=>p.hash),record.programs)
  assert.deepEqual(d.players.map(p=>[p.version,p.room,p.spawn]),record.starts)
  if(fixture)fixtureOnly(d)
  else assert.equal(d.variant,'P')
  const {outcome,row,round}=paired(d,record,ref.maps.find(m=>m.seed===seed),base)
  if(!fixture){
   assert.deepEqual(require('./audit.cjs').validate(d,seed,rotation),outcome)
   assert.equal(row.paid,d.nStats.paid)
   assert.equal(row.back,d.nStats.back)
   assert.equal(row.paid,row.miner+row.truck+row.reserver+row.scout)
  }
  for(const k of ['candidate','v10','third','paid','back','reinvest','surplus','seen','peakActive'])assert(Number.isFinite(row[k]),k)
  const bytes=zlib.gzipSync(JSON.stringify(d),{level:7}),sha=hash(bytes),file=id+'-'+sha.slice(0,10)+'.bin'
  fs.writeFileSync(path.join(dir,file),bytes)
  csv.push(row);matches.push({...round,n:d.limit,file,sha})
  console.log(id,row.passed,row.marginPct,row.surplus)
 }
 assert(matches.length>0)
 if(final)assert.equal(matches.length,10)
 const write=(name,s)=>fs.writeFileSync(path.join(dir,name),s+'\n')
 const manifest={matches,fixture,ticks:protocol.ticks,planned:records.length,protocol:hash(fs.readFileSync(path.join(source,'protocol.json')))}
 write('manifest.json',JSON.stringify(manifest))
 write('results.csv',[Object.keys(csv[0]).join(','),...csv.map(row=>Object.values(row).join(','))].join('\n'))
 fs.copyFileSync(path.join(source,'protocol.json'),path.join(dir,'protocol.json'))
 for(const name of ['index.html','style.css','app.js','paint.js'])fs.copyFileSync(here('web/'+name),path.join(dir,name))
 fs.copyFileSync(here('../l/web/replay.js'),path.join(dir,'replay.js'))
 if(!final){
  fs.mkdirSync(path.join(scratch,'research'),{recursive:true})
  for(const f of ['index.html','research/index.html','lab.css','home.css','v7-preview.png','v8-preview.png'])fs.copyFileSync(path.join(site,f),path.join(scratch,f))
 }
 if(matches.length===records.length)require('./pages-links.cjs').publish(final?site:scratch,matches,protocol,fixture)
 return dir
}
if(require.main===module)console.log(build(process.argv[2]||'--preview'))
module.exports={build,paired,scores}
