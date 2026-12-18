'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),zlib=require('node:zlib')
const {validateHorizons,planScreening,projectRcl5}=require('./fast-screen.cjs')
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replaceAll('\r\n','\n')
const target=process.argv[2]||path.join(__dirname,'../../../docs/triad/screen.html')

const fullHtml=read('../../../docs/triad/index.html')
const b64=fullHtml.match(/<script id="record"[^>]*>([^<]+)<\/script>/)[1]
const fullRun=JSON.parse(zlib.gunzipSync(Buffer.from(b64,'base64')).toString('utf8'))
const recCompact=JSON.parse(read('avoid-recycle-15k.json'))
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
const payload={
 baseline,
 recycle,
 recycleSummary,
 horizons:validateHorizons([10000,12500,15000,20000]),
 plan:planScreening()
}
const v9=read('../../../docs/v9/v9.js')
const map=v9.slice(v9.indexOf('function fit('),v9.indexOf('const lens='))
 .replace('const paint=[new Path2D(),new Path2D()]','const paint=color.map(()=>new Path2D())')
const js=read('screen-view.js').replace('/*V9*/',()=>map)
new Function(js)
const html=read('screen.html')
 .replace('/*THEME*/',()=>read('viewer.css'))
 .replace('/*SCRIPT*/',()=>js)
 .replace('__B64__',()=>zlib.gzipSync(JSON.stringify(payload),{level:9}).toString('base64'))
fs.writeFileSync(target,html)
console.log('Packed screen.html:',Buffer.byteLength(html),'bytes ->',target)
