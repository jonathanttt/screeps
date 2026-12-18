'use strict'
// Recheck the published bundle with Node alone. Engine logs are not needed.
const test=require('node:test')
const assert=require('node:assert/strict')
const crypto=require('node:crypto'),path=require('node:path'),fs=require('node:fs')
const plans=require('./plans.json'),seeds=require('./seeds.json')
const modules=require('./modules.cjs')
const digest=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex')
const doc=name=>fs.readFileSync(path.resolve(__dirname,'../../docs',name),'utf8')
const window={}
require('node:vm').runInNewContext(doc('v8-data.js'),{window},{timeout:30000})
const runs=window.V8DATA.runs
const [keys,...lines]=doc('v8-results.csv').trim().split(/\r?\n/).map(s=>s.split(','))
const rows=Object.fromEntries(lines.map(cells=>{
  assert.equal(cells.length,keys.length)
  const row=Object.fromEntries(keys.map((k,i)=>[k,cells[i]]))
  return [row.id,row]
}))
const fields='rcl progress upgrades harvested remoteHarvest returned build spent bank roads extensions reservation switches multiWorkers'.split(' ')
const markers=new Set(runs.flatMap(r=>[...Object.values(r.milestones),r.stats.tick]))
const at=(r,t)=>r.frames.find(f=>f.tick===t)||r.sameTick[t]
const get=id=>runs.find(r=>r.id===id)
function validateSample(f) {
  assert.equal(f.upgrades,f.progress+(f.rcl===1?0:f.rcl===2?200:45200))
  assert(f.returned<=f.remoteHarvest&&f.remoteHarvest<=f.harvested)
  assert(f.multiWorkers<=f.switches)
  for(const k of fields) assert(Number.isSafeInteger(f[k])&&f[k]>=0,k)
}

test('recreate every world, route, spawn, module hash and candidate pairing',()=>{
  assert.equal(new Set(plans.map(p=>p.id)).size,plans.length)
  assert.equal(runs.length,plans.length)
  assert.equal(lines.length,plans.length)
  assert.equal(Object.keys(rows).length,plans.length)
  assert.equal(new Set(runs.map(r=>r.id)).size,runs.length)
  for(const entry of plans) {
    const r=get(entry.id), row=rows[entry.id], p=modules.expand(entry)
    assert.equal(row.sha256,digest(modules(entry,p)),r.id)
    assert.equal(r.sha256,row.sha256)
    assert.equal(r.map,String(p.seed))
    assert.equal(r.map,row.map)
    assert.equal(r.strategy,p.strategy)
    assert.equal(row.site,p.site)
    assert.equal(row.design,p.design||'')
    assert.equal(row.retireAt,String(p.retireAt??''))
    if (p.design) assert.equal(r.plan.body,({quick:'機動配裝',lean:'節能配裝',buffer:'容量配裝'})[p.design])
    assert.equal(r.baseline,!!entry.baseline)
    assert.equal(+row.baseline,+r.baseline)
    assert.equal(r.parent,entry.parent)
    for(const k of ['site','route','body','work']) assert(r.plan[k]?.length)
    assert(r.description?.length)
    for(const k of ['terrain','coords','controllers','exits','spawn','routes','steps','costs','score','candidateCount'])
      assert.equal(JSON.stringify(r[k]),JSON.stringify(p[k]),r.id+' '+k)
    assert.deepEqual([+row.spawnX,+row.spawnY],p.spawn)
    assert.equal(+row.score,p.score)
    assert.equal(+row.candidateCount,p.candidateCount)
    for(let i=0;i<5;i++) {
      assert.equal(+row['steps'+i],p.steps[i])
      assert.equal(+row['cost'+i],p.costs[i])
    }
    if(!p.remoteSources) assert.equal(r.stats.remoteHarvest+r.stats.returned+r.stats.remoteSpent,0)
  }
  for(const [i,seed] of seeds.entries()) {
    const group=runs.filter(r=>r.map===String(seed))
    const baseline=group.filter(r=>r.baseline)
    assert.equal(baseline.length,1)
    assert.equal(baseline[0].id,'s'+(i+1)+'1')
    assert.equal(rows[baseline[0].id].site,'center')
    assert(+rows[baseline[0].id].remoteSources>0)
    const ranked=prefix=>group.filter(r=>r.id.startsWith(prefix)).sort((a,b)=>
      (a.milestones.rcl3||Infinity)-(b.milestones.rcl3||Infinity)||
      at(b,2000).upgrades-at(a,2000).upgrades||a.id.localeCompare(b.id))
    const sites=ranked('s')
    assert.equal(new Set(sites.map(r=>rows[r.id].site)).size,5)
    for (const r of ranked('o')) {
      const parent=ranked('a')[0]
      assert.equal(r.parent,parent.id)
      const expected=rows[r.id].design==='quick'?sites[0]:parent
      assert.equal(rows[r.id].site,rows[expected.id].site)
    }
    const followups=group.filter(r=>r.id.startsWith('f'))
    assert.equal(followups.length,plans.filter(e=>e.plan.seed===seed && e.id.startsWith('f')).length)
    for (const r of followups) {
      assert.equal(r.parent,sites[0].id)
      assert.equal(rows[r.id].site,rows[sites[0].id].site)
    }
  }
})

test('keep timed-out runs, exact milestone comparisons and balanced CSV energy accounts',()=>{
  for(const r of runs) {
    const row=rows[r.id], m=r.milestones
    assert.equal(r.stats.errors,0)
    assert.equal(r.stats.spent,r.bodies.reduce((n,[,,cost,count])=>n+cost*count,0))
    assert.equal(row.rcl3,String(m.rcl3??''))
    assert.equal(row.rcl2,String(m.rcl2??''))
    assert.equal(r.frames.find(f=>f.rcl>=2)?.tick,m.rcl2)
    assert.equal(r.frames.find(f=>f.rcl>=3)?.tick,m.rcl3)
    assert.equal(r.stats.tick,m.rcl3?Math.max(2000,m.rcl3):4800)
    assert.equal(r.frames.at(-1).tick,+row.end)
    for(const [key,t] of Object.entries(m)) {
      assert.equal(+row[key],t)
      assert(r.frames.some(f=>f.tick===t))
    }
    for(const t of markers) if(t<=r.stats.tick) assert.equal(at(r,t)?.tick,t,r.id+' at '+t)
    const samples=[...r.frames,...Object.values(r.sameTick)].sort((a,b)=>a.tick-b.tick)
    let prior
    for(const f of samples) {
      validateSample(f)
      if(prior) {
        assert(prior.tick<f.tick)
        for(const k of ['switches','multiWorkers','upgrades','harvested','remoteHarvest','returned','spent'])
          assert(f[k]>=prior[k],r.id+' '+k+' '+f.tick)
      }
      prior=f
    }
    for(const [suffix,t] of [['2000',2000],['AtRCL3',m.rcl3],['',r.stats.tick]]) {
      if(!t) {for(const key of fields) assert.equal(row[key+suffix],'');continue}
      const value=k=>Number(row[k+suffix])
      const f=at(r,t)
      for (const k of fields) assert.equal(value(k),f[k],r.id+' '+k+' '+t)
      const expense='loss spent upgrades bank carried buried pile build stored repair'.split(' ')
      assert.equal(value('harvested')+300+value('passive'),expense.reduce((n,k)=>n+value(k),0))
      assert.equal(value('harvested'),value('homeHarvest')+value('remoteHarvest'))
      assert(value('passive')<=t && value('remoteSpent')<=value('spent'))
    }
    for (const [k,v] of Object.entries(r.stats)) if(k!=='tick') assert.equal(+row[k],v)
  }
})

test('browser decoding restores the exact tracks and every sampled creep position',()=>{
  for(const r of runs) {
    assert.equal(digest(r.tracks),r.trackSha256,r.id)
    assert.equal(rows[r.id].trackSha256,r.trackSha256)
    for(const [j,map] of r.terrain.entries()) {
      const samples=new Map(r.frames.map(f=>[f.tick,[]]))
      for(const track of r.tracks[j]) {
        assert(track.length>=3&&track.length%2===1)
        for(let i=1,t=track[0];i<track.length;i+=2,t++) {
          const x=track[i],y=track[i+1]
          assert(t>=1&&t<=r.stats.tick&&x>=0&&x<50&&y>=0&&y<50)
          assert.notEqual(map[50*y+x],'1')
          if(i>1) assert(Math.max(Math.abs(x-track[i-2]),Math.abs(y-track[i-1]))<=1)
          samples.get(t)?.push(y*50+x)
        }
      }
      for(const f of r.frames) {
        const positions=Array.from(f.rooms[j].dots,([,x,y])=>y*50+x)
        assert.deepEqual(samples.get(f.tick).sort(),positions.sort(),r.id+' at '+f.tick)
      }
    }
  }
})
