'use strict'
// node o/pages.cjs --fixture | --preview | --final
// The N fixture is for rendering tests only. Publication requires 10 audited O matches.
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
 assert.equal(base.variant,'N')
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
 const delta={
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
  const stop=t>=2500?{at:2499,room:'W2N2',reason:'loss',until:4250,paid:5000,back:650}:null
  const shift=t>=2750?{at:2714,from:'W2N2',to:'W1N2',cost:600,role:'rc'}:null
  Object.assign(n,{stop,shift,stops:+!!stop,redirects:+!!shift,shifted:shift?.cost||0})
  if(stop&&t<stop.until)for(const s of n.sites)if(s.name===stop.room)Object.assign(s,{state:'pause',until:stop.until})
 }
}
function build(mode){
 assert(['--final','--preview','--fixture'].includes(mode),'use --fixture / --preview / --final')
 const final=mode==='--final',fixture=mode==='--fixture'
 const family=fixture?'N':'O',source=fixture?here('../n'):__dirname
 const protocol=JSON.parse(fs.readFileSync(path.join(source,'protocol.json'),'utf8'))
 const records=fixture?protocol.maps.slice(0,3):protocol.maps
 const scratch=here('scratch/'+(fixture?'fixture':'preview')+'/screeps')
 const prior=JSON.parse(fs.readFileSync(path.join(site,'v21n/manifest.json'),'utf8'))
 const ref=JSON.parse(fs.readFileSync(path.join(site,'v21n/protocol.json'),'utf8'))
 assert.equal(prior.fixture,false)
 assert.equal(prior.matches.length,10)
 assert.deepEqual(ref.maps.map(m=>m.seed),protocol.maps.map(m=>m.seed))
 const dir=path.join(final?site:scratch,'v21o')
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
  const rowN=prior.matches.find(p=>p.seed===seed)
  const packed=fs.readFileSync(path.join(site,'v21n',rowN.file))
  assert.equal(hash(packed),rowN.sha)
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
  else {assert.equal(d.variant,'O');require('./repeat.cjs').compare(d)}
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
 if(!fixture){
  const sum=k=>matches.reduce((s,r)=>s+r[k],0)
  const cost=sum('baseCenterPaid')-sum('baseCenterBack')
  const loss=sum('centerPaid')-sum('centerBack')
  const fmt=v=>v.toLocaleString('en-US')
  const note='<h3>節省的能源從哪裡來？</h3><p>中央房合計虧損由 '+fmt(cost)+' 降到 '+fmt(loss)+'。外礦支出未含軍費。停損、調車和護航同時改動，無法把改善全歸給其中一項。</p>'+
   '<h3>為什麼沒有派預約兵？</h3><p>這批完整對局中，預約兵支出共 '+fmt(sum('reserver'))+' 能源。一般中立礦先派最多 3 WORK 的礦工，5 WORK 礦工卻要求房間已有足夠長的預約。要評估預約收益又得先有超過 3 WORK 和足夠運力，兩個條件容易互相卡住。每 50 tick 取樣的 '+fmt(sum('sampledLanes'))+' 筆礦線裡，只有 '+fmt(sum('reserveCapacity'))+' 筆同時符合這兩項。接下來可比較一次投資預約兵、礦工和補車的整體回本時間。</p>'
  write('index.html',fs.readFileSync(here('web/index.html'),'utf8').replace('<!-- repeat -->',note+require('./repeat.cjs').note()).trimEnd())
 }
 if(!final){
  fs.mkdirSync(path.join(scratch,'research'),{recursive:true})
  for(const f of ['index.html','research/index.html','lab.css','home.css','v7-preview.png','v8-preview.png'])fs.copyFileSync(path.join(site,f),path.join(scratch,f))
 }
 if(matches.length===records.length)require('./pages-links.cjs').publish(final?site:scratch,matches,protocol,fixture)
 return dir
}
if(require.main===module)console.log(build(process.argv[2]||'--preview'))
module.exports={build,paired,scores}
