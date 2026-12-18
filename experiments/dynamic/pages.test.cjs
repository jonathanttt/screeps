'use strict'
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const assert=require('node:assert/strict')
const {seeds,labels,gitHash,sha,historySites,references}=require('./pack.cjs')
const args=process.argv.slice(2),partial=args.includes('--partial')
const root=path.resolve(args.find(k=>!k.startsWith('--'))||path.join(__dirname,'../../docs'))
const read=file=>fs.readFileSync(path.join(root,file),'utf8')
if(!args.includes('--data-only')){
 for(const file of ['index.html',...['v9','v10','v11','v12','dynamic'].map(k=>k+'/index.html')]){
   const html=read(file)
   assert(html.includes('class="brand"')&&html.includes('<nav'),file)
   assert(html.includes('href="'+(file.includes('/')?'../':'')+'lab.css"')&&!html.includes('<style>'),file)
   assert(/<nav\b[\s\S]*?href="(?:\/screeps\/|\.\.\/)?dynamic\/"[\s\S]*?<\/nav>/.test(html),file+' Dynamic nav')
 }
 assert(read('index.html').includes('href="dynamic/"'),'homepage Dynamic entry')
 assert(!/--(west|east|bg|text|line|surface)\s*:/.test(read('dynamic/replay.css')))
 assert(read('dynamic/replay.js').includes('manifest.json'))
}
const m=JSON.parse(read('dynamic/manifest.json'))
if(!partial)for(const seed of seeds)for(const key in labels)assert(m[seed]?.[key],seed+' missing '+key)
function transitions(r,i){
 const {history,phase}=r.logistics[i]
 assert(Array.isArray(history))
 assert.equal(r.frames[0].scores[i].station.phase,'watch','observe before placing any site')
 let last=0,state='watch'
 for(const event of history){
   assert(Number.isInteger(event.tick)&&event.tick>=last&&event.tick<=r.end)
   const next=event.phase
   const allowed={watch:['watch','ground'],ground:['ground','watch','build'],
     build:['build','container','ground','watch'],container:['container','ground','watch']}
   assert(allowed[state].includes(next),state+' -> '+next)
   if(next!=='watch')assert(event.site&&event.tick>r.frames[0].tick)
   last=event.tick;state=next
 }
 assert.equal(state,phase)
 assert.deepEqual(r.frames.at(-1).scores[i].station,r.logistics[i])
}
function balance(f,side,version){
 const s=f.scores[side].station,home=f.rooms[side?8:0]
 const depots=home.depots.filter(d=>d[4]===-1)
 const physical=depots.reduce((n,d)=>n+d[2],0)
 assert.equal(s.deposited+(s.autoStored??0)-s.withdrawn,physical,'container balance T'+f.tick)
 if(version==='container'||s.phase==='container')assert.equal(s.stock,physical)
 if(s.phase==='ground'){
   assert(s.site)
   if(s.stock>0)assert(home.piles.some(([x,y,n])=>Math.max(Math.abs(x-s.site.x),Math.abs(y-s.site.y))<=1&&n===s.stock),'ground balance T'+f.tick)
 }
}
let checked=0
for(const [seed,group] of Object.entries(m)){
 let world
 const refs=references(path.join(root,'dynamic'),seed)
 for(const k of Object.keys(labels))assert(group[k],seed+' incomplete comparison: '+k)
 for(const [version,entry] of Object.entries(group)){
   assert(Object.hasOwn(labels,version))
   if(version==='dynamic')assert.equal(entry.path,seed+'-dynamic-'+entry.hash.slice(0,10)+'.bin')
   else assert.deepEqual(entry,refs[version])
   const b=fs.readFileSync(path.join(root,'dynamic',entry.path))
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
   if(version==='dynamic'){
     assert.deepEqual(r.sites,historySites(r.logistics))
     for(const side of [0,1])transitions(r,side)
   }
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
       for(const side of [0,1])balance(f,side,version)
     }
   }
   checked++
 }
}
assert(checked>0)
console.log('Dynamic race files verified:',checked)
