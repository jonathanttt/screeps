'use strict'
// Join independent continuations only at their shared measured ticks.
// All board positions, holder transitions and counters come from the runs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),zlib=require('node:zlib')
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replaceAll('\r\n','\n')
const [out,control='north-stay',north='north-challenge',center='center-challenge',both='both-challenge']=process.argv.slice(2)
const view=read('../../../docs/v9/v9.js')
const map=view.slice(view.indexOf('function fit('),view.indexOf('const lens='))
 .replace('const paint=[new Path2D(),new Path2D()]','const paint=color.map(()=>new Path2D())')
assert(map.includes('function drawBoard(')&&map.includes('const paint=color.map'))
const names=[control,north,center,both]
const metrics=['upgrades','remoteHarvest','returned','spent','harvested']
const records=names.map((name,i)=>{
 assert(/^[a-z0-9-]+$/.test(name))
 const result=JSON.parse(read('runs/'+name+'/result.json'))
 const {terrain,controllers,coords,players,experiment,rooms,seed,moduleHashes}=result
 assert(result.verified&&result.end===53000&&experiment.from===50000&&seed===11989)
 assert.equal(experiment.variant,i?'challenge':'stay')
 const j=i>=2?4:1
 assert.equal(rooms[j],i>=2?'W2N2':'W2N3')
 assert.equal(experiment.room??1,j)
 // Read a bounded suffix instead of decoding the entire pre-fork history.
 const fd=fs.openSync(path.join(__dirname,'runs',name,'frames.ndjson'),'r')
 const size=fs.fstatSync(fd).size,cap=Math.min(size,8*1024*1024),buf=Buffer.alloc(cap)
 assert.equal(fs.readSync(fd,buf,0,cap,size-cap),cap)
 fs.closeSync(fd)
 const lines=buf.toString('utf8').trimEnd().split('\n')
 const frames=[]
 for(let n=lines.length-1;n>=0;n--){
   const f=JSON.parse(lines[n])
   if(f.tick<50000)break
   if(f.tick%50)continue
   frames.unshift({tick:f.tick,scores:f.scores,rooms:f.rooms})
 }
 assert.equal(frames.length,61)
 for(const [n,f] of frames.entries()){
   assert.equal(f.tick,50000+n*50)
   for(const [k,s] of f.scores.entries()){
     assert.equal(s.tick,f.tick)
     assert.equal(s.rcl,5)
     assert.equal(s.progress+585200,s.upgrades)
     assert.equal(s.remoteHarvest,s.byRoom.reduce((a,b)=>a+b,0))
     if(n)for(const field of metrics)assert(s[field]>=frames[n-1].scores[k][field])
   }
 }
 for(const [k,p] of players.entries()){
   const start=frames[0].scores[k],stop=frames.at(-1).scores[k]
   assert.equal(stop.byRoom[j]-start.byRoom[j],experiment.energy[k])
   for(const field of metrics){
     assert.equal(stop[field],p.stats[field])
     assert.equal(stop[field]-start[field],experiment.delta[k][field])
   }
 }
 if(i>=2){
   assert.equal(experiment.agents.length,i===3?8:4)
   assert.equal(experiment.agents.reduce((s,v)=>s+v[2],0),i===3?5200:2600)
   assert.equal(experiment.target,i===3?'both':'W2N2')
   if(i===3){
    assert(experiment.agents.every((a,k)=>a[1].startsWith(k%2?'north-':'center-')))
    assert.equal(experiment.extra.room,1)
    let overlap=0
    for(let t=50001;t<=53000;t++){
      if(experiment.history.findLast(h=>h.tick<=t).holder===0&&experiment.extra.history.findLast(h=>h.tick<=t).holder===0)overlap++
    }
    assert.equal(overlap,experiment.overlap)
    for(const [k,s] of frames.at(-1).scores.entries())assert.equal(s.byRoom[1]-frames[0].scores[k].byRoom[1],experiment.extra.energy[k])
    for(const f of frames.slice(1))assert.equal(f.rooms[1].holder,experiment.extra.history.findLast(h=>h.tick<=f.tick).holder)
   }
   assert(experiment.attacks>0)
   assert.equal(experiment.history[0].holder,1)
   const held=[0,0,0]
   experiment.history.forEach(({tick,holder},n)=>{
     if(holder>=0)held[holder]+=(experiment.history[n+1]?.tick||53001)-tick
   })
   assert.deepEqual(held,experiment.reserved)
   for(const f of frames.slice(1))assert.equal(f.rooms[4].holder,experiment.history.filter(s=>s.tick<=f.tick).at(-1).holder)
 }
 return {terrain,controllers,coords,players,experiment,rooms,seed,moduleHashes,frames}
})
for(const r of records.slice(1)){
 for(const key of ['terrain','controllers','coords','rooms','moduleHashes'])assert.deepEqual(r[key],records[0][key])
 assert.deepEqual(r.frames[0],records[0].frames[0])
 assert.deepEqual(r.experiment.base,records[0].experiment.base)
}
assert.equal(records[0].experiment.attacks,0)
const gap=f=>f.scores[1].upgrades-f.scores[0].upgrades
const startGap=gap(records[0].frames[0])
assert(startGap>0)
const rows=[['tick','strategy','player','W2N2_owner','W2N3_owner','W2N2_energy','W2N3_energy','alive','outside',...metrics.map(k=>k+'_delta'),'east_minus_west','gap_closed','gap_improvement_vs_stay']]
for(let n=0;n<=60;n++)for(const [i,r] of records.entries()){
 const f=r.frames[n],held=j=>r.players[f.rooms[j].holder]?.name||'neutral'
 for(const [k,p] of r.players.entries()){
   const b=r.frames[0].scores[k],s=f.scores[k]
   rows.push([f.tick,['stay','W2N3','W2N2','both'][i],p.name,held(4),held(1),s.byRoom[4]-b.byRoom[4],s.byRoom[1]-b.byRoom[1],s.alive,s.outside,
     ...metrics.map(key=>s[key]-b[key]),gap(f),startGap-gap(f),gap(records[0].frames[n])-gap(f)])
 }
}
const csv=rows.map(a=>a.join(',')).join('\r\n')+'\r\n'
const bytes=zlib.gzipSync(JSON.stringify({records,csv}),{level:6})
const html=read('center.html').replace('/*MAP*/',()=>map).replace('__REPLAYS__',()=>bytes.toString('base64'))
fs.writeFileSync(out+'.csv',csv)
fs.writeFileSync(out+'.html',html)
console.log('Validated 4 common starts, 61 shared frames each, event totals, GCL, 4/8 agents, ownership and CSV',bytes.length)
for(const [i,r] of records.entries()){
 const f=r.frames.at(-1),first=r.frames[0]
 console.log(names[i],{startGap,gap:gap(f),closed:startGap-gap(f),improvement:gap(records[0].frames.at(-1))-gap(f),delta:r.experiment.delta,peak:Math.max(...r.frames.map(v=>v.scores[0].alive)),byRoom:f.scores.map((s,k)=>s.byRoom.map((v,j)=>v-first.scores[k].byRoom[j]))})
}
