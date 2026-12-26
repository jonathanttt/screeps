'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {arena,validate,match,hash}=require('./map.cjs')
const {pilot,smoke,challenge,defend}=require('./draw.json')
const roster=['B','O','Counter+','C']
const seeds=[smoke,...pilot,...challenge,...defend]
const all=[0,1,2,3]
test('every draw is connected, deterministic and has four equal home interiors',()=>{
  const layouts=new Set(),terrains=new Set()
  for(const seed of seeds){
    const w=arena(seed)
    assert.equal(validate(w),true)
    assert.deepEqual(w.rooms,['W4N4','W3N4','W2N4','W1N4','W4N3','W3N3','W2N3','W1N3',
      'W4N2','W3N2','W2N2','W1N2','W4N1','W3N1','W2N1','W1N1'])
    assert.equal(w.homes[0],0)
    assert.equal(w.controllers.length,16)
    for(const i of w.homes){
      const neighbors=[i%4?i-1:-1,i%4<3?i+1:-1,i>3?i-4:-1,i<12?i+4:-1]
      assert(neighbors.filter(j=>j>=0&&!w.homes.includes(j)).length>=2)
    }
    layouts.add(w.homes.join())
    terrains.add(hash(w.terrain))
  }
  assert(layouts.size>=3)
  assert.equal(terrains.size,seeds.length)
  assert.deepEqual(arena(smoke),arena(smoke))
})
test('ground-truth validation rejects a one-sided exit or unequal starts',()=>{
  const w=arena(smoke),m=[...w.terrain[0]]
  const e=m.findIndex((c,i)=>i%50===49&&c==='0')
  assert(e>0)
  m[e]='1'
  const changed=structuredClone(w)
  changed.terrain[0]=m.join('')
  assert.throws(()=>validate(changed),/unpaired exit/)
  w.spawns[1]=[0,0]
  assert.throws(()=>validate(w))
})
test('all candidates rotate through all seats without embedded rival or map knowledge',()=>{
  for(const versions of [roster,['P','V22','A','D'],['E','B','Counter+','C']]){
    const games=all.map(i=>match(smoke,i,versions))
    for(const index of all){
      const seats=games.map(r=>r.league.roles[index])
      assert.deepEqual(seats.slice().sort(),all)
      for(const r of games){
        const i=r.league.roles[index],p=r.players[i],m=r.modules[i]
        assert.deepEqual(r.league.versions,versions)
        assert.deepEqual(r.league.normalized,games[0].league.normalized)
        assert.deepEqual(r.world,games[0].world)
        assert.equal(r.candidate,r.league.roles[0])
        assert.equal(p.version,versions[index])
        assert.equal(p.hash,hash(m))
        assert.equal(p.room,r.world.homes[i])
        assert.deepEqual(p.spawn,r.world.spawns[i])
        assert(m.localSight.includes('Game.rooms')&&!m.plan)
        const code=Object.values(m).join('\n')
        assert.deepEqual([...new Set(code.match(/[WE]\d+[NS]\d+/g))],[r.world.rooms[p.room]])
        assert(!code.includes(String(smoke)))
      }
    }
  }
})
test('three-player packages survive migration, changing only the home binding',()=>{
  const before=require('../engine/match.cjs').match(smoke,0,0,'B','O')
  const after=match(smoke,0,roster)
  assert.deepEqual(after.league.normalized.slice(0,3),before.league.normalized)
  assert.throws(()=>match(smoke,4,roster))
  assert.throws(()=>match(smoke,1,['A','B','C','A']))
  assert.throws(()=>match(smoke,1,['A','B','C','V10']))
})
