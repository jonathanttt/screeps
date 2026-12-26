'use strict'
// Additional survivor sample only. No mutations, bots or runtime invocations.
// A local autosave may be written between ticks, never substitute it for the
// final synchronized ledger or for a complete history of body parts.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const hash=modules=>require('node:crypto').createHash('sha256').update(JSON.stringify(modules)).digest('hex')
const signature=hashes=>hashes.slice().sort().join(',')
const blank=()=>({economic:0,injured:0,disabled:0,moveOnly:0,critical:0,remaining:0})
const jobs=t=>t==='carry'||t==='work'
function inspect(objects,index,tick,n=3){
 const sides=Array.from({length:n},blank)
 for(const o of objects){
   if(o.type!=='creep'||o.spawning||!(o.hits>0)||!o.body.some(p=>jobs(p.type)))continue
   const s=sides[index.get(o.user)]
   if(!s)continue
   s.economic++
   if(o.hits>=o.hitsMax)continue
   s.injured++
   if(o.hits<=90)s.critical++
   const alive=o.body.filter(p=>p.hits>0)
   if(alive.some(p=>jobs(p.type)))continue
   s.disabled++
   if(alive.length&&alive.every(p=>p.type==='move'))s.moveOnly++
   if(Number.isFinite(o.ageTime))s.remaining+=Math.max(0,o.ageTime-tick)
 }
 return sides
}
function summarize(version='i'){
 assert(['h','i','j','k'].includes(version))
 const dir=path.join(__dirname,'..',version)
 const results=path.join(dir,'results'),scratch=path.join(dir,'scratch')
 const valid=version==='k'?/^K-\d+-[012]-20000\.json$/:version==='j'?/^J-\d+-[012]-20000\.json$/:version==='h'?/^A[28]-\d+-[012]-20000\.json$/:/^(I[0-4]|P|C)-\d+-[012]-20000\.json$/
 const matches=new Map(),rows=[],seen=new Set()
 if(!fs.existsSync(results)||!fs.existsSync(scratch))return []
 for(const file of fs.readdirSync(results).filter(f=>valid.test(f))){
   const r=JSON.parse(fs.readFileSync(path.join(results,file),'utf8'))
   const {variant,seed,rotation:i,players,rooms}=r
   assert.equal([variant,seed,i,20000].join('-')+'.json',file)
   const key=signature(players.map(p=>p.hash))
   assert(!matches.has(key),'Ambiguous pair of programs for '+file)
   matches.set(key,{variant,seed,i,players,rooms})
 }
 for(const id of fs.readdirSync(scratch)){
   if(!/^[012]-[\w-]+$/.test(id))continue
   const file=path.join(scratch,id,'db.json')
   if(!fs.existsSync(file))continue
   const db=JSON.parse(fs.readFileSync(file,'utf8'))
   const col=name=>db.collections.find(c=>c.name===name).data
   const tick=Number(col('env').find(o=>o.data.gameTime!=null)?.data.gameTime)
   if(!(tick>=19000&&tick<=20000))continue
   const code=col('users.code').map(u=>[u.user,hash(u.modules)])
   const key=signature(code.map(u=>u[1])),m=matches.get(key)
   if(!m)continue
   const {variant,seed,i,players,rooms}=m
   assert(!seen.has(key),'More than one eligible autosave for '+variant+' '+seed)
   assert.equal(Number(id[0]),i)
   const index=new Map(code.map(([user,h])=>[user,players.findIndex(p=>p.hash===h)]))
   assert.equal(new Set(index.values()).size,players.length)
   const objects=col('rooms.objects')
   for(const [owner,j] of index){
     const p=players[j]
     assert(objects.some(o=>o.type==='spawn'&&o.user===owner&&o.room===rooms[p.room]&&o.x===p.spawn[0]&&o.y===p.spawn[1]))
   }
   seen.add(key)
   rows.push({variant,seed,i,tick,sides:inspect(objects,index,tick,players.length)})
 }
 return rows.sort((a,b)=>a.variant.localeCompare(b.variant)||a.i-b.i)
}
module.exports={summarize,inspect}
if(require.main===module){
 const version=process.argv[2]||'i',rows=summarize(version)
 if(process.argv.includes('--verify-h')){
   assert.equal(version,'h')
   assert.equal(rows.length,6)
   const totals=rows.flatMap(r=>r.sides).reduce((s,a)=>[s[0]+a.injured,s[1]+a.disabled,s[2]+a.moveOnly,s[3]+a.critical],[0,0,0,0])
   assert.deepEqual(totals,[75,74,74,22])
   assert.deepEqual(rows.map(r=>r.tick),[19915,19861,19929,19807,19823,19891])
   const v10=rows.map(r=>r.sides[(2-r.i+3)%3])
   assert.equal(v10.reduce((n,s)=>n+s.injured,0),73)
   assert(v10.every(s=>s.moveOnly===s.injured))
 }
 console.log(JSON.stringify(rows))
}
