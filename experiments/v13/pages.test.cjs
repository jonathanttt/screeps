'use strict'
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),z=require('node:zlib')
const {gitHash,seeds,labels,moduleDigest}=require('./pack.cjs')
const {prepare}=require('./plan.cjs')
const args=process.argv.slice(2),full=args.includes('--full')||args.includes('--under-30k')
const root=args.find(a=>!a.startsWith('--'))||path.resolve(__dirname,'../../docs')
const read=p=>fs.readFileSync(path.join(root,p),'utf8')

const html=read('v13/index.html')
assert(html.includes('class="brand"')&&html.includes('href="/screeps/v13/"'))
assert(html.includes('href="../lab.css"')&&!html.includes('<style>'))
assert(!/--(west|east|bg|text|line|surface)\s*:/.test(read('v13/replay.css')))
assert(read('v13/replay.js').includes('manifest.json'))

const manifest=JSON.parse(read('v13/manifest.json'))
assert(manifest['41019'],'Missing original 41019 controls')
if(full)for(const seed of seeds)for(const version of Object.keys(labels))
  if(version==='v13range'&&!manifest[seed]?.[version]){
    // Reuse the exact same packaged race for identical player modules.
    assert.deepEqual(prepare(seed,'open','v13range').modules,prepare(seed,'open','v13steady').modules)
    assert.equal(manifest[seed].v13steady.alsoRange,true)
  }else assert(manifest[seed]?.[version],'Missing '+seed+'/'+version)
let races=0
for(const [id,group] of Object.entries(manifest)){
  const seed=Number(id)
  assert(seeds.includes(seed))
  assert(group.v10&&group.v11&&group.v13,'Missing controls or original V13 on '+seed)
  const {world,players}=prepare(seed,'open','v13')
  for(const [version,m] of Object.entries(group)){
    const control=version==='v10'||version==='v11'
    if(m.alsoRange){
      assert.equal(version,'v13steady')
      assert(!group.v13range)
      assert.deepEqual(prepare(seed,'open','v13range').modules,prepare(seed,'open','v13steady').modules)
    }
    assert(control||Object.hasOwn(labels,version))
    if(!control&&(m.moduleHash||seed!==41019||version!=='v13')){
      assert.equal(m.moduleHash,moduleDigest(prepare(seed,'open',version).modules),m.path+' AI source')
    }
    const prefix=control?'../v11/':''
    assert.equal(m.path,prefix+seed+'-'+version+'-'+m.hash.slice(0,10)+'.bin')
    const buf=fs.readFileSync(path.join(root,'v13',m.path))
    assert.equal(buf.length,m.size,m.path)
    assert.equal(gitHash(buf),m.hash,m.path)
    const r=JSON.parse(z.gunzipSync(buf))
    // The V11 archive includes V10 and V11 controls without explicit version tags.
    if(!control){assert.equal(r.version,version);assert.equal(r.seed,seed)}
    for(const k of ['terrain','coords','controllers','rooms'])assert.deepEqual(r[k],world[k],m.path+' '+k)
    assert.equal(r.players.length,2);assert.equal(m.summary.length,2);assert.equal(r.logistics.length,2)
    assert.equal(r.end,m.end);assert.equal(r.end,r.frames.at(-1).tick)
    assert.equal(r.end,Math.max(...r.players.map(p=>p.milestones.rcl5)))
    assert.equal(r.frames[0].tick,1)
    const snap=r.frames.find(f=>f.tick===25000)
    assert(snap,m.path+' missing T25000')
    for(const [i,p] of r.players.entries()){
      assert.equal(p.room,i?8:0)
      assert.deepEqual(p.spawn,players[i].spawn)
      assert.equal(p.target,players[i].target)
      assert.deepEqual(p.stats,r.frames.at(-1).scores[i])
      for(const level of [3,4,5]){
        const field='rcl'+level,t=p.milestones[field]
        assert(Number.isSafeInteger(t)&&t>0,m.path+' missing '+field)
        assert.equal(t,r.frames.find(f=>f.scores[i].rcl>=level)?.tick,m.path+' '+field)
        if(level>=4)assert.equal(t,m.summary[i][field])
      }
      const s=snap.scores[i],summary=m.summary[i]
      assert.equal(summary.up25,s.upgrades)
      assert.equal(summary.home25,s.harvested-s.remoteHarvest)
      assert.equal(summary.returned25,s.returned)
      for(const [key,value] of Object.entries(r.logistics[i]))assert.deepEqual(value,summary[key])
      assert(!r.logistics[i].station)
    }
    let tick=0
    for(const frame of r.frames){
      assert(frame.tick>tick&&frame.tick-tick<=50)
      tick=frame.tick
      assert.equal(frame.rooms.length,9)
      assert.equal(frame.scores.length,2)
      for(const s of frame.scores){
        assert.equal(s.tick,tick)
        assert.equal(s.upgrades,[0,0,200,45200,180200,585200,1800200][s.rcl]+s.progress)
        assert.equal(s.mine0+s.mine1,s.remoteHarvest)
      }
    }
    races++
  }
}
console.log('V13 shared theme, manifests, map parity, scores and replay hashes verified:',races,'races')

// Optional performance gate, separate from integrity tests on slower controls.
if(args.includes('--under-30k')){
  for(const seed of seeds){
    const group=manifest[seed]
    const pick=group.v13range||(group.v13steady.alsoRange&&group.v13steady)
    for(const s of pick.summary)assert(s.rcl5>0&&s.rcl5<30000,seed+' RCL 5 in '+s.rcl5)
    console.log('v13range',seed,...pick.summary.map(s=>s.rcl5))
  }
}
