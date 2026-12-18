'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),zlib=require('node:zlib')
const {validateHorizons,planScreening,projectRcl5}=require('./fast-screen.cjs')
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replaceAll('\r\n','\n')
const target=process.argv[2]||path.join(__dirname,'../../../docs/triad/screen.html')

const fullHtml=read('../../../docs/triad/index.html')
const b64=fullHtml.match(/<script id="record"[^>]*>([^<]+)<\/script>/)[1]
const fullRun=JSON.parse(zlib.gunzipSync(Buffer.from(b64,'base64')).toString('utf8'))
const sha=()=>require('node:crypto').createHash('sha256')
const id=process.argv[3]
function snapshot(){
 assert(/^[a-z0-9_-]+$/.test(id))
 const dir='runs/'+id+'/'
 const {seed,mode,vacant,homes,end,rate,elapsed,verified,trace,engine,processor,moduleHashes,players,screen}=JSON.parse(read(dir+'result.json'))
 assert.equal(screen,true)
 const frames=read(dir+'frames.ndjson').trim().split('\n').map(line=>{
   const f=JSON.parse(line)
   f.rooms=f.rooms.map(({sources,holder,reservation})=>({sources,holder,reservation}))
   return f
 })
 for(const p of players)delete p.targets
 return {id,seed,mode,vacant,homes,end,rate,elapsed,verified,trace,engine,processor,moduleHashes,players,frames}
}
const recCompact=id?snapshot():JSON.parse(read('avoid-recycle-15k.json'))
assert.equal(recCompact.seed,fullRun.seed)
assert.deepEqual(recCompact.homes,fullRun.players.map(p=>p.room))
assert.deepEqual(recCompact.players.map(p=>p.policy),['rush','rush','avoid-recycle'])
const seats=Object.fromEntries(recCompact.players.map(p=>[p.room,p.policy]))
const {modules,world}=require('./world.cjs').prepare(recCompact.seed,recCompact.mode,{vacant:recCompact.vacant,seats})
for(const k of ['terrain','coords','controllers','rooms'])assert.deepEqual(world[k],fullRun[k])
assert.deepEqual(modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,sha().update(v).digest('hex')]))),recCompact.moduleHashes)
const digest=sha()
for(const f of recCompact.frames)digest.update(JSON.stringify([f.tick,f.scores,f.contest,f.rooms.map(r=>[r.sources,r.holder,[]])]))
assert.equal(digest.digest('hex'),recCompact.trace)
assert.equal(recCompact.verified,true)
assert.equal(recCompact.end,15000)

const targetTicks=recCompact.frames.map(f=>f.tick)
const baseFrames=targetTicks.map(t=>{
 const f=fullRun.frames.find(x=>x.tick===t)
 assert(f,'missing baseline tick '+t)
 return {
   tick:f.tick,
   contest:f.contest,
   scores:f.scores,
   rooms:f.rooms.map(r=>({dots:[],sources:r.sources,piles:[],structures:[],trails:[],holder:r.holder,reservation:r.reservation}))
 }
})
const sharedWorld={
 rooms:fullRun.rooms,
 terrain:fullRun.terrain,
 controllers:fullRun.controllers,
 coords:fullRun.coords,
 exits:fullRun.exits
}
const baseline={...sharedWorld,seed:fullRun.seed,mode:fullRun.mode,end:15000,players:fullRun.players,frames:baseFrames}
const recycle={
 ...sharedWorld,
 seed:recCompact.seed,
 mode:recCompact.mode,
 end:recCompact.end,
 rate:recCompact.rate,
 elapsed:recCompact.elapsed,
 trace:recCompact.trace,
 engine:recCompact.engine,
 processor:recCompact.processor,
 players:recCompact.players,
 frames:recCompact.frames.map(f=>({
   tick:f.tick,
   contest:f.contest,
   scores:f.scores,
   rooms:f.rooms.map(r=>({dots:[],sources:r.sources,piles:[],structures:[],trails:[],holder:r.holder,reservation:r.reservation}))
 }))
}
const f10=recycle.frames.find(f=>f.tick===10000),f15=recycle.frames.at(-1)
const recycleSummary={
 players:recycle.players.map((p,i)=>({
   name:p.name,
   policy:p.policy,
   ...projectRcl5(f15.scores[i].upgrades,f10.scores[i].upgrades,15000,5000)
 }))
}
// The exhaustive scan is an optional challenger. Retain only its small
// summary, not a second copy of the 31-frame replay.
const all=JSON.parse(read('avoid-recycle-all-15k.json'))
assert.equal(all.verified,true)
assert.equal(all.mode,'avoid-recycle-all')
assert.equal(all.seed,recCompact.seed)
assert.deepEqual(all.homes,recCompact.homes)
assert.equal(all.end,recCompact.end)
const challenger=require('./world.cjs').prepare(all.seed,all.mode,{vacant:all.vacant})
assert.deepEqual(challenger.modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,sha().update(v).digest('hex')]))),all.moduleHashes)
const payload={
 allSummary:{...all.north,...projectRcl5(all.north.upgrades,all.north.upgrades10000,all.end)},
 baseline,
 recycle,
 recycleSummary,
 horizons:validateHorizons([10000,12500,15000,20000]),
 plan:planScreening()
}
const v9=read('../../../docs/v9/v9.js')
const map=v9.slice(v9.indexOf('function fit('),v9.indexOf('const lens='))
 .replace('const paint=[new Path2D(),new Path2D()]','const paint=color.map(()=>new Path2D())')
 // The compact view omits movement traces and the full viewer's layer controls.
 .replaceAll("$('trails').checked",'false')
 .replaceAll("$('labels').checked",'true')
 .replace("||(view==='single'&&b!==lens?Math.round($('focus').clientWidth/3):0)",'')
assert(!map.includes('$('),'unexpected dependency on V9 controls')
const js=read('screen-view.js').replace('/*V9*/',()=>map)
new Function(js)
const html=read('screen.html')
 .replace('/*THEME*/',()=>read('viewer.css'))
 .replace('/*SCRIPT*/',()=>js)
 .replace('__B64__',()=>zlib.gzipSync(JSON.stringify(payload),{level:9}).toString('base64'))
if(id)fs.writeFileSync(path.join(__dirname,'avoid-recycle-15k.json'),JSON.stringify(recCompact)+'\n')
fs.writeFileSync(target,html)
console.log('Packed screen.html:',Buffer.byteLength(html),'bytes ->',target)
