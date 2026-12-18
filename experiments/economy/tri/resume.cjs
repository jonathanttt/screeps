'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
function open(source,dir,work,server){
 assert(/^[a-z0-9_-]+$/.test(source))
 const root=path.join(__dirname,'runs',source)
 const read=file=>fs.readFileSync(path.join(root,file),'utf8')
 const current=fs.existsSync(path.join(root,'boundary.json'))
 const checkpoint=current?JSON.parse(read('boundary.json')):null
 const prev=checkpoint?.result||JSON.parse(read('progress.json'))
 const dbFile=current?'engine/'+checkpoint.file:'engine/db.json'
 const db=JSON.parse(read(dbFile))
 const rows=name=>db.collections.find(c=>c.name===name)?.data||[]
 const env=rows('env')[0].data,through=Number(env.gameTime)-1
 const rooms=prev.rooms
 assert.equal(rows('rooms.intents').length,0)
 for(const r of rooms){
   const history=env['roomHistory:'+r]
   assert.equal(Math.max(...Object.keys(history).map(Number)),through)
   assert(!history[through+1])
 }
 const users=prev.players.map(p=>rows('users').find(u=>u.username===p.name))
 const objects=rows('rooms.objects')
 assert.equal(new Set(users.map(u=>u._id)).size,3)
 for(const [i,u] of users.entries()){
   const m=JSON.parse(env['memory:'+u._id])
   assert.equal(Math.max(...Object.values(m.survey).map(s=>s.seen)),through)
   const ctrl=objects.find(o=>o.user===u._id&&o.type==='controller')
   assert.equal(ctrl.progress+[0,0,200,45200,180200,585200,1800200,5445200][ctrl.level],u.gcl-1)
 }
 fs.mkdirSync(work,{recursive:true})
 const file=path.join(work,'resumed.json')
 fs.copyFileSync(path.join(root,dbFile),file)
 const start=server.startProcess.bind(server)
 server.startProcess=(name,lib,opts)=>start(name,lib,name==='storage'?{...opts,DB_PATH:file}:opts)
 const lines=read('frames.ndjson').trimEnd().split('\n')
 while(lines.length&&JSON.parse(lines.at(-1)).tick>through)lines.pop()
 const final=JSON.parse(lines.at(-1))
 if(current)assert.equal(final.tick,through)
 assert(through-final.tick>=0&&through-final.tick<50)
 fs.writeFileSync(path.join(dir,'frames.ndjson'),lines.join('\n')+'\n')
 return {through,frameCount:lines.length,
   bot(i){
     const id=users[i]._id
     return {id,getData:async k=>(await server.common.storage.db.users.findOne({_id:id}))[k]}
   },
   restore({players,contest,result,trace,owner,seen,last,outbound,edges}){
     assert.deepEqual(result.moduleHashes,prev.moduleHashes)
     for(const line of lines){
       const f=JSON.parse(line)
       trace.update(JSON.stringify([f.tick,f.scores,f.contest,f.rooms.map(r=>[r.sources,r.holder,r.dots.sort()])]))
     }
     const gaps=result.gaps=[...(prev.gaps||[])]
     const sum=objects.reduce((z,o)=>z+(o.type==='source'?o.invaderHarvested||0:0),0)
     const delta=sum-final.scores.reduce((z,s)=>z+s.harvested,0)-gaps.reduce((z,g)=>z+g.energy,0)
     if(through>final.tick){
       assert(delta>=0)
       gaps.push({from:final.tick+1,to:through,energy:delta})
     }else assert.equal(delta,0)
     for(const [i,p] of players.entries()){
       p.milestones=prev.players[i].milestones
       p.stats={...final.scores[i],upgrades:users[i].gcl-1}
       const ctrl=objects.find(o=>o.user===users[i]._id&&o.type==='controller')
       assert.equal(ctrl.level,p.stats.rcl)
       assert(ctrl.level<5||p.milestones.rcl5)
       delete p.stats.targets;delete p.stats.seen
     }
     contest.splice(0,contest.length,...final.contest)
     for(const c of objects.filter(o=>o.type==='creep')){
       seen.set(c._id,owner(c))
       if(!c.spawning)last.set(c._id,{room:rooms.indexOf(c.room),pos:c.y*50+c.x})
     }
     if(checkpoint){
       for(const [id,e] of checkpoint.outbound)outbound.set(id,e)
       for(const [i,m] of checkpoint.edges.entries())edges[i]=new Map(m)
     }
     console.log('Restored all rooms and accounts through',through,'unattributed statistics',gaps)
   }}
}
async function save({dir,env,result,edges,seen,outbound,last}){
 const key='boundary-'+(Math.floor(result.end/500)%2)+'.json'
 assert.equal(await env.hget('TRIAD_BOUNDARY_v1',key),key)
 const payload={file:key,result,edges:edges.map(m=>[...m]),outbound:[...outbound].filter(([id])=>seen.has(id)&&last.has(id))}
 fs.writeFileSync(path.join(dir,'boundary.tmp'),JSON.stringify(payload))
 fs.renameSync(path.join(dir,'boundary.tmp'),path.join(dir,'boundary.json'))
}
module.exports={open,save}
