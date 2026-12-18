'use strict'
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),z=require('node:zlib')
const {gitHash,sha}=require('./pack.cjs')
const root=process.argv[2]||path.resolve(__dirname,'../../docs')
const read=p=>fs.readFileSync(path.join(root,p),'utf8')

const html=read('v13/index.html')
assert(html.includes('class="brand"')&&html.includes('href="/screeps/v13/"'))
assert(html.includes('href="../lab.css"')&&!html.includes('<style>'))
assert(!/--(west|east|bg|text|line|surface)\s*:/.test(read('v13/replay.css')))
assert(read('v13/replay.js').includes('manifest.json'))

const m=JSON.parse(read('v13/manifest.json'))
assert(m['41019']?.v10&&m['41019']?.v11&&m['41019']?.v13)
let world
for(const [key,r] of Object.entries(m['41019'])){
 const binPath=path.resolve(root,'v13',r.path)
 const b=fs.readFileSync(binPath)
 assert.equal(b.length,r.size,key+' size')
 assert.equal(gitHash(b),r.hash,key+' gitHash')
 const o=JSON.parse(z.gunzipSync(b))
 const plan=sha(JSON.stringify([o.terrain,o.controllers,o.coords,o.players.map(p=>[p.spawn,p.target])]))
 assert.equal(plan,(world??=plan),'world mismatch '+key)
 assert.equal(r.end,o.frames.at(-1).tick)
 assert.equal(r.end,Math.max(...r.summary.map(x=>x.rcl5)))
 for(const [i,p] of o.players.entries())assert.equal(p.milestones.rcl5,r.summary[i].rcl5)
}
console.log('V13 shared theme, manifest, world parity and race hashes verified')
