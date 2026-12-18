'use strict'
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const root=process.argv[2]||path.resolve(__dirname,'../../docs')
const read=p=>fs.readFileSync(path.join(root,p),'utf8')
for(const p of ['index.html','v9/index.html','v10/index.html','v11/index.html']){
 const html=read(p)
 assert(html.includes('href="/screeps/v11/"')&&html.includes('class="brand"'),p)
 assert(html.includes('href="'+(p.includes('/')?'../':'')+'lab.css"')&&!html.includes('<style>'),p)
}
assert(read('index.html').includes('href="v11/"'))
assert(!/--(west|east|bg|text|line|surface)\s*:/.test(read('v11/replay.css')))
const m=JSON.parse(read('v11/manifest.json'))
assert(m[41019].v11relay&&m[41019].v11staff)
for(const seed of ['41019','59366','11989']){
 assert(m[seed].v10&&m[seed].v11)
 let world
 for(const [key,r] of Object.entries(m[seed])){
   const b=fs.readFileSync(path.join(root,'v11',r.path))
   assert.equal(b.length,r.size)
   assert.equal(require('node:crypto').createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),r.hash)
   const o=JSON.parse(require('node:zlib').gunzipSync(b))
   const plan=JSON.stringify([o.terrain,o.controllers,o.coords,o.players.map(p=>[p.spawn,p.target])])
   assert.equal(plan=== (world??=plan),true,seed+key)
   assert.equal(r.end,o.frames.at(-1).tick)
   assert.equal(r.end,Math.max(...r.summary.map(x=>x.rcl5)))
   for(const [i,p] of o.players.entries())assert.equal(p.milestones.rcl5,r.summary[i].rcl5)
 }
}
console.log('V11 navigation, shared theme, race hashes, worlds and finishes verified')
