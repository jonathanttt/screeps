'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),zlib=require('node:zlib')
const [id,target]=process.argv.slice(2)
assert(/^[a-z0-9_-]+$/.test(id))
const read=(file)=>fs.readFileSync(path.join(__dirname,file),'utf8').replaceAll('\r\n','\n')
const dir='runs/'+id+'/'
const ready=fs.existsSync(path.join(__dirname,dir+'result.json'))
const run=JSON.parse(read(dir+(ready?'result.json':'progress.json')))
const rows=read(dir+'frames.ndjson').split('\n').slice(0,run.frameCount)
run.frames=rows.map(r=>JSON.parse(r))
assert.equal(run.frames.at(-1).tick,run.end)
const {frames}=run
for(const [n,f] of frames.entries()){
 assert(f.tick>(frames[n-1]?.tick||0))
 assert(f.rooms.length===9&&f.scores.length===3)
 for(const [i,s] of f.scores.entries()){
   assert.equal(s.tick,f.tick)
   assert.equal(s.remoteHarvest,s.byRoom.reduce((a,b)=>a+b,0))
   assert.equal(s.alive,f.rooms.reduce((a,b)=>a+b.dots.filter(d=>d[4]===i).length,0))
   assert(s.seen>=s.targets.length&&s.seen<=6)
   assert(s.targets.every(j=>run.players[i].targets.includes(j)))
   if(n)for(const k of ['remoteHarvest','returned','upgrades','harvested'])assert(s[k]>=frames[n-1].scores[i][k])
 }
 for(const [j,r] of f.rooms.entries()){
   const c=f.contest[j]
   assert(c.same<=c.ticks&&c.triple<=c.ticks&&c.ticks<=f.tick)
   assert(r.holder>=-1&&r.holder<=2)
   assert(r.trails.every(t=>t[4]>=0&&t[4]<3))
 }
}
const v9=read('../../../docs/v9/v9.js')
const map=v9.slice(v9.indexOf('function fit('),v9.indexOf('const lens='))
 .replace('const paint=[new Path2D(),new Path2D()]','const paint=color.map(()=>new Path2D())')
assert(map.includes('function drawBoard(')&&map.includes('const paint=color.map'))
const js=read('viewer.js').replace('/*V9*/',()=>map)
new Function(js)
const html=read('viewer.html').replace('/*THEME*/',()=>read('viewer.css'))
  .replace('/*SCRIPT*/',()=>js)
  .replace('__B64__',()=>zlib.gzipSync(JSON.stringify(run),{level:3}).toString('base64'))
fs.writeFileSync(target,html)
console.log(id,run.end,frames.length,'frames',Buffer.byteLength(html),'bytes, verified:',ready)
