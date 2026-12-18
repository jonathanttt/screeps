'use strict'
// Offline verification of a packed replay and the engine/interval exports.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const crypto=require('node:crypto'),zlib=require('node:zlib')
const [id,filename]=process.argv.slice(2)
assert(/^[a-z0-9_-]+$/.test(id))
const read=name=>fs.readFileSync(path.join(__dirname,'runs',id,name),'utf8')
const result=JSON.parse(read('result.json'))
const html=fs.readFileSync(filename,'utf8')
const encoded=html.match(/<script id="record"[^>]*>([^<]+)<\/script>/)[1]
const {frames,...info}=JSON.parse(zlib.gunzipSync(Buffer.from(encoded,'base64')))
assert.equal(info.verified,true)
assert.deepEqual(info,result)
assert.equal(frames.length,info.frameCount)
const byTick=new Map(frames.map(f=>[f.tick,f]))
const digest=crypto.createHash('sha256')
for(const f of frames){
 digest.update(JSON.stringify([f.tick,f.scores,f.contest,f.rooms.map(r=>[r.sources,r.holder,r.dots.sort()])]))
 for(const [i,s] of f.scores.entries()){
   assert.equal(s.progress+[0,0,200,45200,180200,585200,1800200,5445200][s.rcl],s.upgrades)
   assert.equal(s.remoteHarvest,s.byRoom.reduce((a,b)=>a+b,0))
   assert.equal(s.tick,f.tick)
   assert.equal(s.seen>=s.targets.length,true)
   for(const j of s.targets)assert(info.players[i].targets.includes(j))
 }
 for(const c of f.contest){
   assert.equal(c.pairs.reduce((a,b)=>a+b,0),c.ticks+2*c.triple)
 }
}
assert.equal(digest.digest('hex'),info.trace)
assert.equal(frames.at(-1).tick,info.end)
assert(info.end>=50000)
for(const [i,p] of info.players.entries()){
 for(const level of [2,3,4,5])assert.equal(frames.find(f=>f.scores[i].rcl===level)?.tick,p.milestones['rcl'+level])
 assert.equal(p.stats.upgrades,frames.at(-1).scores[i].upgrades)
 assert.equal(p.stats.returned,frames.at(-1).scores[i].returned)
}
const lines=read('intervals.csv').trim().split(/\r?\n/)
const head=lines.shift().split(',')
const data=lines.map(l=>Object.fromEntries(l.split(',').map((v,i)=>[head[i],v])))
for(const p of info.players){
 const group=data.filter(r=>r.player===p.name)
 assert.equal(group.length,Math.ceil(info.end/500))
 for(const k of ['harvested','remoteHarvest','returned','upgrades','spent','reserveTicks']){
   assert.equal(group.reduce((z,r)=>z+Number(r[k+'_delta']),0),p.stats[k])
 }
 assert.equal(group.reduce((z,r)=>z+Number(r.excluded_ticks),0),(info.gaps||[]).reduce((z,g)=>z+g.to-g.from+1,0))
}
for(let t=50;t<=info.end;t+=50)assert(byTick.has(t))
console.log('Verified packed frames, trace, GCL, RCL times, co-harvest pairs, CSV and interval coverage',info.end,frames.length,info.trace)
