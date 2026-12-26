'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {hash}=require('../l/match.cjs')
const {maps}=require('../l/protocol.json')
const {validate}=require('../l/audit.cjs')
const {value}=require('../k/pack.cjs')
const {match}=require('./match.cjs')
const ids={Counter:'V18.C',Block:'V21.A',V10:'V10'}
const times=[6000,10000,15000,20000]
const total=a=>a.reduce((x,y)=>x+y,0)
const mean=a=>total(a)/a.length
function median(a){
 const s=a.slice().sort((x,y)=>x-y)
 return (s[Math.floor((s.length-1)/2)]+s[Math.floor(s.length/2)])/2
}
function signTest(d){
 const a=d.filter(x=>x!==0),n=a.length
 const w=a.filter(x=>x>0).length
 let terms=1,tail=1
 for(let i=1;i<=Math.min(w,n-w);i++){terms*= (n+1-i)/i;tail+=terms}
 return Math.min(1,2*tail/2**n)
}
function describe(run,t){
 const f=run.frames.find(x=>x.tick===t),out={}
 for(const [name,id] of Object.entries(ids)){
   const i=run.players.findIndex(p=>p.version===id)
   const s=f.scores[i],l=f.ledger[i],a=f.account.sides[i]
   const assets=l.creepValue+l.spawningValue+l.builtValue
   out[name]={score:value(s,l),liquid:l.liquid,assets,upgrade:s.upgrades,home:s.harvest-s.remoteHarvest,
     inbound:s.returned,army:a.raidCost+a.escortCost,raids:a.raidCount,escorts:a.escortCount,losses:l.attackDeaths}
 }
 return out
}
function checkPair(l,m){
 for(const field of ['rooms','terrain','coords','controllers','sites','seed','rotation','limit','engine'])assert.deepEqual(l[field],m[field],field)
 for(const [n,p] of l.players.entries()){
   const q=m.players[n]
   assert.equal(p.room,q.room)
   assert.deepEqual(p.spawn,q.spawn)
   assert.equal(p.build,q.build)
   if(p.version==='V10')assert.deepEqual([p.version,p.hash],[q.version,q.hash])
   else assert.equal(q.version,p.version==='V18.C'?'V21.A':'V18.C')
 }
}
function pair(map,n){
 const read=(dir,v)=>{
   const src=path.join(__dirname,dir,'results',[v,map.seed,map.rotation,20000].join('-')+'.json')
   const d=JSON.parse(fs.readFileSync(src))
   const verified=validate(d,map.seed,n,v==='M'?match:require('../l/match.cjs').match,v)
   assert.equal(map.terrain,hash(d.terrain))
   const x=describe(d,20000)
   assert.deepEqual([x.Block.score,x.V10.score,x.Counter.score],[verified.candidate,verified.v10,verified.third])
   return d
 }
 const l=read('../l','L'),m=read('.','M')
 checkPair(l,m)
 const seats=Object.fromEntries(Object.entries(ids).map(([name,id])=>[name,l.rooms[l.players.find(p=>p.version===id).room]]))
 const rows=Object.fromEntries(times.map(t=>[t,[describe(l,t),describe(m,t)]]))
 return {seed:map.seed,batch:map.batch,seats,rows,programs:m.players.map(x=>x.hash)}
}
function gap(game,field='score'){return game.Counter[field]-game.Block[field]}
function contrast([a,b],field='score'){
 const x=gap(a,field),y=gap(b,field)
 return {effect:(x+y)/2,seat:(x-y)/2,atOriginalCounter:a.Counter[field]-b.Block[field],atOriginalBlock:b.Counter[field]-a.Block[field]}
}
function objective(g,name){
 const other=name==='Counter'?'Block':'Counter'
 return g[name].score>g[other].score&&5*g[name].score>=6*g.V10.score
}
function aggregate(list){
 assert(list.length)
 const pairs=list.map(x=>x.rows[20000]),games=pairs.flat()
 const effects=pairs.map(p=>contrast(p).effect)
 const count=(a,f)=>a.filter(f).length
 const metrics={}
 for(const field of Object.keys(games[0].Counter)){
   const a=pairs.map(p=>contrast(p,field).effect)
   metrics[field]={mean:mean(a),median:median(a),positive:count(a,x=>x>0)}
 }
 const stages=times.map(t=>{
   const a=list.map(x=>contrast(x.rows[t]).effect)
   const raw=list.flatMap(x=>x.rows[t].map(g=>gap(g)))
   const final=games.map(g=>gap(g))
   return {t,positive:count(a,x=>x>0),mean:mean(a),median:median(a),ties:count(a,x=>x===0),
     flips:count(a,(v,i)=>v*effects[i]<0),falseDrops:count(a,(v,i)=>v<=0&&effects[i]>0),
     rawFlips:count(raw,(v,i)=>v*final[i]<0)}
 })
 const summary={n:list.length,metrics,stages,signP:signTest(effects),
   min:Math.min(...effects),max:Math.max(...effects),tie:count(effects,x=>x===0),
   winL:count(pairs,p=>gap(p[0])>0),winM:count(pairs,p=>gap(p[1])>0),
   split:count(pairs,([a,b])=>gap(a)*gap(b)<0),
   bothLocations:count(pairs,p=>{const g=contrast(p);return g.atOriginalCounter>0&&g.atOriginalBlock>0}),
   passedL:count(pairs,p=>objective(p[0],'Counter')),passedM:count(pairs,p=>objective(p[1],'Counter')),
   rel:100*(total(games.map(g=>g.Counter.score))/total(games.map(g=>g.Block.score))-1)}
 for(const name of Object.keys(ids)){
   const opponents=Object.keys(ids).filter(k=>k!==name)
   const averages=Object.fromEntries(Object.keys(games[0].Block).map(k=>[k,mean(games.map(g=>g[name][k]))]))
   const first=g=>opponents.every(k=>g[name].score>g[k].score)
   summary[name]={averages,first:count(games,first),firstBoth:count(pairs,p=>p.every(first))}
   if(name!=='V10'){
     const rival=name==='Counter'?'Block':'Counter'
     Object.assign(summary[name],{win:count(games,g=>g[name].score>g[rival].score),
       sweep:count(pairs,p=>p.every(g=>g[name].score>g[rival].score)),
       lead20:count(games,g=>5*g[name].score>=6*g.V10.score),
       pass:count(games,g=>objective(g,name)),passBoth:count(pairs,p=>p.every(g=>objective(g,name)))})
   }
 }
 return summary
}
function compile(final){
 const list=[]
 for(const [i,map] of maps.entries()){
   const src=path.join(__dirname,'results',['M',map.seed,map.rotation,20000].join('-')+'.json')
   if(fs.existsSync(src))list.push(pair(map,i))
   else if(final)throw Error('Incomplete map '+map.seed)
 }
 if(!list.length)return console.log('No pairs yet')
 const groups=[0,1,2].map(n=>list.filter(r=>!n||r.batch===n)).map(a=>a.length?aggregate(a):null)
 const data={list,groups}
 // Shared terrain once per seed, plus four synchronized tactical snapshots.
 const scenes=list.map(({seed})=>{
   const map=maps.find(m=>m.seed===seed)
   const games=['L','M'].map(v=>{
     const d=JSON.parse(fs.readFileSync(path.join(__dirname,v==='L'?'../l':'.','results',[v,seed,map.rotation,20000].join('-')+'.json')))
     const owner=i=>Object.values(ids).indexOf(d.players[i].version)
     return {d,shots:times.map(t=>d.frames.find(f=>f.tick===t).creeps.map(([i,j,x,y,role,e])=>[owner(i),j,x,y,role==='intercept'?2:e?1:0])),
       spawns:d.players.map((p,i)=>[owner(i),p.room,...p.spawn])}
   })
   const {terrain,coords,rooms}=games[0].d
   return {terrain,coords,rooms,games:games.map(({shots,spawns})=>({shots,spawns}))}
 })
 const rows=[]
 for(const r of list)for(const t of times){
   const [l,m]=r.rows[t]
   const a={batch:r.batch,seed:r.seed,tick:t,originalCounterSeat:r.seats.Counter,originalBlockSeat:r.seats.Block,v10Seat:r.seats.V10,
      ...contrast([l,m]),originalGap:gap(l),swappedGap:gap(m)}
   for(const [seat,g] of [['original',l],['reversed',m]])for(const name of Object.keys(ids)){
     for(const [field,v] of Object.entries(g[name]))a[seat+'_'+name+'_'+field]=v
     if(name!=='V10')a[seat+'_'+name+'_pass']=objective(g,name)
   }
   rows.push(a)
 }
 const out=path.join(__dirname,final?'report':'scratch')
 fs.mkdirSync(out,{recursive:true})
 fs.writeFileSync(path.join(out,'pairs.csv'),[Object.keys(rows[0]).join(','),...rows.map(a=>Object.values(a).join(','))].join('\n')+'\n')
 fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(data)+'\n')
 if(fs.existsSync(path.join(__dirname,'template.html')))fs.writeFileSync(path.join(out,'index.html'),
    fs.readFileSync(path.join(__dirname,'template.html'),'utf8').replace('/*DATA*/',()=>JSON.stringify({...data,scenes})))
 console.log(groups.map(x=>x&&[x.n,x.metrics.score,x.winL,x.winM,x.Counter.sweep,x.Counter.passBoth,x.signP]))
}
if(require.main===module)compile(process.argv.includes('--final'))
module.exports={contrast,signTest,checkPair,aggregate,objective,describe}
