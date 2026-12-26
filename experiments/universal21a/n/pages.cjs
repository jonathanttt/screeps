'use strict'
// node n/pages.cjs --fixture | --preview | --final
// The L fixture is for rendering tests only. Publication requires 10 audited N matches.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const crypto=require('node:crypto'),zlib=require('node:zlib')
const {value}=require('../k/pack.cjs')
const hash=buf=>crypto.createHash('sha256').update(buf).digest('hex')
const here=name=>path.resolve(__dirname,name)
const ids=['V21.A','V10','V18.C']
function military(f,i){
 const s=f.account.sides[i]
 return s.raidCost+s.escortCost
}
function scores(d,f){
 return ids.map(v=>d.players.findIndex(p=>p.version===v)).map(i=>value(f.scores[i],f.ledger[i]))
}
function describe(d,record){
 const {frames,seed,rotation,limit,players,engine,rooms}=d
 const [a,b,c]=ids.map(v=>players.findIndex(p=>p.version===v))
 const last=frames.at(-1),x=last.switchI.n
 const [candidate,v10,third]=scores(d,last),vsV10=candidate*5>=6*v10,beatsThird=candidate>third
 const outcome={candidate,v10,third,vsV10,beatsThird,passed:vsV10&&beatsThird}
 const points=[1,1500,3000,6000,10000,15000,20000].map(t=>{const f=frames.find(p=>p.tick===t);return {tick:t,scores:scores(d,f),returned:f.scores[a].returned,military:military(f,a),back:f.switchI.n?.back??0,paid:f.switchI.n?.paid??0}})
 const first=test=>frames.find(test)?.tick||null
 const milestones={seen:first(f=>f.switchI.n?.seen>0),open:first(f=>f.switchI.n?.active?.length),income:first(f=>f.switchI.n?.back>0),
  renew:first(f=>f.switchI.n?.reinvest>0),clash:first(f=>f.account.combat[a][c].first||f.account.combat[c][a].first),
  retaliation:first(f=>f.switchI.enemy?.retaliation||f.switchI.enemy?.retaliatoryShots>0),
  growth:first(f=>f.switchI.n?.active?.length>1)}
 let gap=0,gapFrom=null,start=null,previous=0,payback=null
 for(const f of frames){
  const n=f.switchI.n
  if(n.paid>0&&n.back>=n.paid)payback??=f.tick
  else payback=null
  if(n.back>previous)start=f.tick
  if(start!==null&&f.tick-start>gap){gap=f.tick-start;gapFrom=start}
  previous=n.back
 }
 const late=frames.find(f=>f.tick===15000).switchI.n
 const distances={near:[],center:[],far:[]}
 for(const site of x.sites){
  if(!site.paid)continue
  const j=rooms.indexOf(site.name),home=players[a].room
  const hops=Math.abs(j%3-home%3)+Math.abs(Math.floor(j/3)-Math.floor(home/3))
  assert(hops>0)
  distances[hops===1?'near':j===4?'center':'far'].push(site)
 }
 const sectors={}
 for(const [k,sites] of Object.entries(distances)){
  sectors[k+'Count']=sites.length
  sectors[k+'Positive']=sites.filter(x=>x.back>x.paid).length
  sectors[k+'Paid']=sites.reduce((v,x)=>v+x.paid,0)
  sectors[k+'Back']=sites.reduce((v,x)=>v+x.back,0)
 }
 const row={...sectors,gap,gapFrom,payback,lateIncomeRate:(x.back-late.back)/5000,lateSurplus:x.back-late.back-(x.paid-late.paid),
  counterDamage:last.account.combat[c][a].hpLoss,nDamage:last.account.combat[a][c].hpLoss,
  seed,rotation,ticks:limit,...outcome,marginPct:v10>0?(candidate/v10-1)*100:null,
  vsCounterPlus:candidate-third,shortfall:Math.max(0,Math.ceil(2.4*v10)/2-candidate,third+.5-candidate),
  ...milestones,seen:x.seen,peakActive:d.nStats?.maxActive??Math.max(...frames.map(f=>f.switchI.n?.active?.length||0)),paid:x.paid,back:x.back,
  surplus:x.back-x.paid,reinvest:x.reinvest,miner:d.nStats?.byRole?.rm||0,truck:d.nStats?.byRole?.rc||0,reserver:d.nStats?.byRole?.rv||0,scout:d.nStats?.byRole?.scout||0,retaliationShots:d.nStats?.counterShots??null,retaliationTicks:d.nStats?.retaliationTicks??null,multiTicks:d.nStats?.multiTicks??null}
 for(const [i,tag] of [[a,'n'],[b,'v10'],[c,'counter']]){
  const s=last.scores[i],ledger=last.ledger[i],cost=last.cost[i]
  const fields={Home:rooms[players[i].room],Rcl:s.rcl,Upgrades:s.upgrades,Local:s.harvest-s.remoteHarvest,
   External:s.remoteHarvest,Returned:s.returned,Delivered:last.flow[i].delivered,Spawn:cost.spawn,Military:military(last,i),
   Deaths:ledger.attackDeaths,Liquid:ledger.liquid,Hash:players[i].hash,
   Built:ledger.builtValue,Units:ledger.creepValue+ledger.spawningValue,Construction:cost.build,Repair:cost.repair,
   Recon:(i===a?d.orders:i===c?d.counterOrders:[])?.filter(o=>o.tag==='recon').reduce((sum,o)=>sum+o.cost,0)||0}
  for(const [k,v] of Object.entries(fields))row[tag+k]=v
 }
 return {outcome,row,round:{...row,points,engine,roles:[a,b,c],labels:ids.map(v=>rooms[players.find(p=>p.version===v).room]),terrain:record.terrain}}
}
function fixtureOnly(d){
 const i=d.players.findIndex(p=>p.version==='V21.A')
 for(const f of d.frames){
  const s=f.scores[i],paid=f.cost[i].remoteCars,back=f.flow[i].delivered,active=Object.keys(s.rooms)
  f.switchI.n={seen:active.length,active,paid,back,reinvest:Math.min(paid,back),
   sites:active.map(name=>({name,seen:f.tick,stock:120,net:300,threat:0,back:15,paid:20})),
   last:active.length?{room:active[0],at:f.tick,cost:500,gain:350,reason:'open',role:'rm'}:null}
  f.switchI.counter={mode:'wait'}
 }
}
function build(mode){
 assert(['--final','--preview','--fixture'].includes(mode),'use --fixture / --preview / --final')
 const final=mode==='--final',fixture=mode==='--fixture'
 const family=fixture?'L':'N',source=fixture?here('../l'):__dirname
 const protocol=JSON.parse(fs.readFileSync(path.join(source,'protocol.json'),'utf8'))
 const records=fixture?protocol.maps.slice(0,3):protocol.maps
 const scratch=here('scratch/'+(fixture?'fixture':'preview')+'/screeps')
 const site=here('../../../../pages-frontier')
 const dir=path.join(final?site:scratch,'v21n')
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
  const filename=path.join(source,'results',id+'.json')
  if(!fs.existsSync(filename)){assert(!final,'missing '+id);continue}
  const d=JSON.parse(fs.readFileSync(filename,'utf8'))
  assert.equal(d.limit,20000)
  assert.equal(d.frames.length,401)
  assert.equal(d.frames[0].tick,1)
  assert(d.frames.every((f,j)=>f.tick===(j*50||1)))
  assert.equal(d.seed,seed);assert.equal(d.rotation,rotation)
  assert.deepEqual(d.players.map(p=>p.hash),record.programs)
  assert.deepEqual(d.players.map(p=>[p.version,p.room,p.spawn]),record.starts)
  if(fixture)fixtureOnly(d)
  else assert.equal(d.variant,'N')
  const {outcome,row,round}=describe(d,record)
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
 else fs.copyFileSync(here('../m/report/pairs.csv'),path.join(dir,'m-pairs.csv'))
 return dir
}
if(require.main===module)console.log(build(process.argv[2]||'--preview'))
module.exports={build,describe,scores}
