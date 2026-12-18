'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const {generate,plan} = require('./world.cjs')
const seeds = require('./seeds.json')
const modes = ['center','local','trade','upgrade','rush']
const range = ([x,y],[a,b]) => Math.max(Math.abs(x-a),Math.abs(y-b))
const ix = ([x,y]) => y*50+x
const adj = [-51,-50,-49,-1,1,49,50,51]

test('the three published seeds reproduce the full room pair before any base choice',()=>{
  const hashes={
    71339:'ccf407e2946dbb4e5e4fc0a0c9d97d3ebb290b67cd21c50522fb99a53841141c',
    89549:'3372d69930306015352fd3354dd6c06e2496e7f2d23236097dce71efa9c2152d',
    64550:'e553359d57ffbbf6ae24c4a788eade31e864e43195b1635a3d2742ba55240003'
  }
  for (const seed of seeds) {
    const w=generate(seed)
    assert.equal(w.spawn,undefined)
    for (const mode of modes) assert.deepEqual(plan(w,mode),plan(generate(seed),mode))
    assert.equal(createHash('sha256').update(JSON.stringify(w)).digest('hex'),hashes[seed])
    assert.deepEqual(w,generate(seed))
  }
  assert.throws(()=>plan(generate(seeds[0]),'unsupported'),/Unknown placement/)
})

function checkRoom(w,j,blocked) {
  const map=w.terrain[j].split('')
  assert.match(w.terrain[j],/^[012]{2500}$/)
  assert.equal(w.coords[j].length,2)
  for(const pos of [...w.coords[j],w.controllers[j]]) {
    assert.equal(map[ix(pos)],'1')
    assert.ok(adj.filter(d=>map[ix(pos)+d]!=='1').length>=5)
    assert.ok(adj.filter(d=>map[ix(pos)+d]==='0').length>=4)
  }
  assert.ok(range(...w.coords[j])>=12)
  for (const p of w.coords[j]) assert.ok(range(p,w.controllers[j])>=10)
  for(let n=0;n<50;n++) {
    assert.equal(map[n],'1')
    assert.equal(map[2450+n],'1')
    assert.equal(map[n*50+(j?49:0)],'1')
    const exit=n*50+(j?0:49)
    assert.equal(map[exit],w.exits.includes(n)?'0':'1')
    map[exit]='1'
  }
  if (blocked) map[ix(blocked)]='1'
  const q=[50*w.exits[0]+(j?1:48)]
  map[q[0]]='1'
  for (const i of q) for(const d of adj) {
    if (map[i+d]==='1') continue
    map[i+d]='1'
    q.push(i+d)
  }
  assert.ok(map.every(t=>t==='1'),'all interior tiles connect without using border teleports')
}
test('fixed and additional seeds have connected terrain, working space and matching exit groups',()=>{
  const groups=new Set(),layouts=new Set()
  for (const seed of [...seeds,...Array.from({length:32},(_,i)=>i)]) {
    const w=generate(seed)
    groups.add(w.exits.filter((y,i)=>y!==w.exits[i-1]+1).length)
    layouts.add(JSON.stringify(w.coords))
    checkRoom(w,0)
    checkRoom(w,1)
    for (const mode of modes) {
      const {spawn,candidateCount}=plan(w,mode)
      assert.ok(candidateCount>0)
      assert.equal(w.terrain[0][ix(spawn)],'0')
      assert.ok(adj.filter(d=>w.terrain[0][ix(spawn)+d]!=='1').length>=7)
      checkRoom(w,0,spawn)
    }
  }
  assert.deepEqual([...groups].sort(),[1,2])
  assert.equal(layouts.size,32+seeds.length)
})

// Independent forward relaxation. Entering a border teleports immediately,
// so the eastern arrival node has the same cost as the western exit.
function fromSpawn(w,spawn) {
  const map=w.terrain.join(''), dist=new Float64Array(5000).fill(Infinity)
  const q=[ix(spawn)]
  dist[q[0]]=0
  for (const i of q) {
    const arriving = i>=2500 && i%50===0
    for(const d of adj) {
      const k=i+d
      if (arriving && d!==-49 && d!==1 && d!==51) continue
      if (map[k]==='1' || (k>=2500 && k%50===0)) continue
      const n=k<2500 && k%50===49 ? k+2500-49 : k
      const cost=dist[i]+(map[k]==='2'?5:1)
      if (cost<dist[n]) { dist[n]=cost; q.push(n) }
    }
  }
  return dist
}
test('all five routes have legal contiguous steps, minimal weighted cost and the correct targets',()=>{
  for(const seed of seeds) for(const mode of modes) {
    const w=generate(seed), p=plan(w,mode)
    const dist=fromSpawn(w,p.spawn)
    const targets=w.coords.flat().concat([w.controllers[0]])
    assert.equal(p.routes.length,5)
    p.routes.forEach((route,k)=>{
      const room=+(k===2 || k===3), radius=k===4?3:1
      assert.deepEqual(route[0],[0,...p.spawn])
      assert.equal(route.at(-1)[0],room)
      assert.ok(range(route.at(-1).slice(1),targets[k])<=radius)
      let cost=0,steps=0,crossings=0
      for (let i=1;i<route.length;i++) {
        const [r,x,y]=route[i], [s,a,b]=route[i-1]
        const tile=w.terrain[r][y*50+x]
        assert.ok(tile==='0'||tile==='2')
        if (r!==s) {
          assert.deepEqual([s,a,b,r,x],[0,49,y,1,0])
          assert.ok(w.exits.includes(y))
          crossings++
        } else {
          assert.equal(range([x,y],[a,b]),1)
          cost+=tile==='2'?5:1
          steps++
        }
      }
      let min=Infinity
      for (let dx=-radius;dx<=radius;dx++) for (let dy=-radius;dy<=radius;dy++)
        min=Math.min(min,dist[room*2500+ix(targets[k])+dx+50*dy])
      assert.equal(crossings,room)
      assert.equal(cost,min)
      assert.equal(cost,p.costs[k])
      assert.equal(steps,p.steps[k])
    })
  }
})

test('rush preserves every mining square and shortens the bootstrap trip',()=>{
  for(const seed of seeds) {
    const w=generate(seed), rush=plan(w,'rush')
    const nearest=Math.min(...w.coords[0].map(source=>range(source,rush.spawn)))
    assert.ok(nearest>=2)
    const first=p=>Math.min(...p.costs.slice(0,2))
    for(const mode of modes) assert.ok(first(rush)<=first(plan(w,mode)))
    for(const mode of modes.filter(m=>m!=='rush'))
      assert.ok(w.coords[0].every(source=>range(source,plan(w,mode).spawn)>=5))
  }
})
