'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const z=require('node:zlib'),crypto=require('node:crypto')
const {summary,value}=require('../k/pack.cjs')
const {hash,match}=require('./match.cjs')
const {validate}=require('./audit.cjs')
const protocol=require('./protocol.json')
const digest=b=>crypto.createHash('sha256').update(b).digest('hex')
const fixed='4ee1fad6e808030634476cc808ddd599d982a8c2023a9433110fdb0428649d20'
// Count sampled frames, not individual orders. Count once per player even
// when more than one miner, truck or interceptor is close to the line.
function cover(d,i){
 const home=d.players[i].room
 const all={outside:0,near:0}
 for(const x of d.frames){
   const line=x.creeps.filter(o=>o[0]===i&&o[1]!==home&&['rm','rc'].includes(o[4]))
   if(!line.length)continue
   all.outside++
   if(x.creeps.some(o=>o[0]===i&&o[4]==='intercept'&&line.some(m=>m[1]===o[1]&&Math.max(Math.abs(m[2]-o[2]),Math.abs(m[3]-o[3]))<=3)))all.near++
 }
 return all
}
function pack(dir,final){
 assert.equal(hash(protocol),fixed,'pre-registered protocol changed')
 const batches=[1,2].map(batch=>({batch,seeds:protocol.maps.filter(x=>x.batch===batch).map(x=>x.seed)}))
 const rounds=[],csv=[]
 const text=(name,str)=>fs.writeFileSync(path.join(dir,name),str+'\n')
 fs.mkdirSync(dir,{recursive:true})
 for(const [n,m] of protocol.maps.entries()){
   const id=['L',m.seed,m.rotation,protocol.ticks].join('-')
   const src=path.join(__dirname,'results',id+'.json')
   if(!fs.existsSync(src)){assert(!final,'missing '+id);continue}
   const d=JSON.parse(fs.readFileSync(src))
   assert.equal(hash(d.terrain),m.terrain)
   assert.deepEqual(d.players.map(p=>p.hash),m.programs)
   assert.deepEqual(d.players.map(p=>[p.version,p.room,p.spawn]),m.starts)
   const s=validate(d,m.seed,n,match)
   const seats=['V21.A','V10','V18.C'].map(v=>d.players.findIndex(p=>p.version===v))
   const [a,v,c]=seats,[candidate,v10,third]=seats.map(j=>value(d.players[j].stats,d.ledger[j]))
   const vsV10=5*candidate>=6*v10,beatsThird=candidate>third,passed=vsV10&&beatsThird
   assert.deepEqual(s,{candidate,v10,third,vsV10,beatsThird,passed})
   const b=z.gzipSync(JSON.stringify(d),{level:9})
   const sha=digest(b),file=id+'-'+sha.slice(0,10)+'.bin'
   fs.writeFileSync(path.join(dir,file),b)
   const proximity={Block:cover(d,a),Counter:cover(d,c)}
   const row={blockNear:proximity.Block.near,blockOutside:proximity.Block.outside,counterNear:proximity.Counter.near,counterOutside:proximity.Counter.outside,batch:m.batch,seed:d.seed,rotation:d.rotation,ticks:d.limit,block:candidate,v10,counter:third,
     vsV10pct:((candidate/v10-1)*100).toFixed(3),vsCounterPct:((candidate/third-1)*100).toFixed(3),
     lead20:vsV10,beatsThird,passed,shortfall:Math.max(0,Math.ceil(v10*12/5)/2-candidate,third+.5-candidate),
     counterShots:d.counter.shots,guardTicks:d.counter.protected,retasks:d.counter.retasks,
     counterToBlock:d.account.combat[c][a].damage,blockToCounter:d.account.combat[a][c].damage,
     counterToV10:d.account.combat[c][v].damage,blockToV10:d.account.combat[a][v].damage}
   for(const [idx,j] of seats.entries()){
     const name=['block','v10','counter'][idx],p=d.players[j],s=p.stats,h=d.account.sides[j]
     for(const [label,num] of Object.entries({Room:d.rooms[p.room],Home:s.harvest-s.remoteHarvest,External:s.remoteHarvest,
       Inbound:s.returned,Upgrade:s.upgrades,RCL:s.rcl,Spawn:d.cost[j].spawn,Military:h.raidCost+h.escortCost,
       Escorts:h.escortCount,Raids:h.raidCount,Damage:d.ledger[j].damage,Deaths:d.ledger[j].attackDeaths,Hash:p.hash}))
       row[name+label]=num
   }
   csv.push(row)
   rounds.push({...summary(d,file,sha),proximity,variant:'Block',pressureCase:'counter',batch:m.batch,counterOrders:d.counterOrders,counter:d.counter})
   console.log(row.batch,m.seed,candidate,v10,third,row.vsV10pct,row.vsCounterPct,vsV10,beatsThird,passed)
 }
 assert(csv.length,'no completed results')
 if(final)assert.equal(rounds.length,20)
 for(const f of ['style.css','index.html','app.js','field.html','field.css','field.js','replay.js'])fs.copyFileSync(path.join(__dirname,'web',f),path.join(dir,f))
 fs.copyFileSync(path.join(__dirname,'protocol.json'),path.join(dir,'protocol.json'))
 text('manifest.json',JSON.stringify({rounds,pilots:[],batches,protocol:fixed,restarts:require('./restarts.json')}))
 text('results.csv',[Object.keys(csv[0]).join(','),...csv.map(r=>Object.values(r).join(','))].join('\n'))
 for(const batch of [1,2,0]){
   const group=csv.filter(r=>!batch||r.batch===batch)
   const count=f=>group.filter(f).length
   console.log({batch,n:group.length,first:count(r=>r.block>Math.max(r.v10,r.counter)),lead20:count(r=>r.lead20),
     beatsCounter:count(r=>r.beatsThird),both:count(r=>r.passed)})
 }
}
if(require.main===module){
 const final=process.argv[2]==='--final'
 assert(final||!process.argv[2]||process.argv[2]==='--preview')
 pack(path.resolve(__dirname,final?'../../../../pages-frontier/v21l':'scratch/preview'),final)
}
module.exports={pack,cover}
