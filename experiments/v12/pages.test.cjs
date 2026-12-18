'use strict'
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const assert=require('node:assert/strict')
const {seeds,labels,gitHash,sha}=require('./pack.cjs')
const args=process.argv.slice(2),partial=args.includes('--partial')
const root=path.resolve(args.find(k=>!k.startsWith('--'))||path.join(__dirname,'../../docs'))
const read=file=>fs.readFileSync(path.join(root,file),'utf8')
if(!args.includes('--data-only')){
 for(const file of ['index.html',...['v9','v10','v11','v12'].map(k=>k+'/index.html')]){
   const html=read(file)
   assert(html.includes('class="brand"')&&html.includes('<nav'),file)
   assert(html.includes('href="'+(file.includes('/')?'../':'')+'lab.css"')&&!html.includes('<style>'),file)
   assert(/<nav\b[\s\S]*?href="(?:\/screeps\/|\.\.\/)?v12\/"[\s\S]*?<\/nav>/.test(html),file+' V12 nav')
 }
 assert(read('index.html').includes('href="v12/"'),'homepage V12 entry')
 assert(!/--(west|east|bg|text|line|surface)\s*:/.test(read('v12/replay.css')))
 assert(read('v12/replay.js').includes('manifest.json'))
}
const m=JSON.parse(read('v12/manifest.json'))
if(!partial)for(const seed of seeds)for(const key in labels)assert(m[seed]?.[key],seed+' missing '+key)
let checked=0
for(const [seed,group] of Object.entries(m)){
 let world
 for(const [version,entry] of Object.entries(group)){
   assert(Object.hasOwn(labels,version))
   assert.equal(entry.path,seed+'-'+version+'-'+entry.hash.slice(0,10)+'.bin')
   const b=fs.readFileSync(path.join(root,'v12',entry.path))
   assert.equal(entry.size,b.length);assert.equal(entry.hash,gitHash(b))
   const r=JSON.parse(z.gunzipSync(b))
   assert.equal(r.seed,+seed);assert.equal(r.version,version)
   const digest=sha(JSON.stringify([r.terrain,r.controllers,r.rooms,r.coords,r.players.map(p=>[p.room,p.spawn,p.target])]))
   assert.equal(digest,entry.worldHash);assert.equal(digest,world??=digest,seed+' '+version)
   assert.equal(r.players.length,2);assert.equal(r.logistics.length,2)
   assert.equal(entry.end,r.end);assert.equal(r.end,r.frames.at(-1).tick)
   assert.equal(r.end,Math.max(...r.players.map(p=>p.milestones.rcl5)))
   for(const [i,p] of r.players.entries()){
     assert.equal(p.room,i?8:0)
     assert.equal(p.milestones.rcl5,entry.summary[i].rcl5)
     assert(r.frames.some(f=>f.tick===p.milestones.rcl5&&f.scores[i].rcl>=5))
     for(const k in r.logistics[i])assert.deepEqual(entry.summary[i][k],r.logistics[i][k])
   }
   if(version==='v10')assert.equal(r.sites.length,0)
   for(const s of r.sites){
     assert.equal(s.kind,'hub');assert.equal(s.room,r.players[s.side].room)
     assert([s.x,s.y].every(n=>Number.isInteger(n)&&n>=0&&n<50))
     assert.notEqual(r.terrain[s.room][s.y*50+s.x],'1')
     assert(Number.isInteger(s.field))
   }
   let tick=0
   for(const f of r.frames){
     assert(f.tick>tick);tick=f.tick
     assert.equal(f.rooms.length,9);assert.equal(f.scores.length,2)
     for(const room of f.rooms)assert(Array.isArray(room.piles))
     if(version!=='v10'){
       for(const s of f.scores)assert(Object.hasOwn(s,'station'))
       for(const room of f.rooms)assert(Array.isArray(room.depots))
     }
   }
   checked++
 }
}
assert(checked>0)
console.log('V12 race files verified:',checked)
