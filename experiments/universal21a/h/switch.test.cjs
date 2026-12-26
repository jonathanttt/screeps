'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const base=require('../f/match.cjs'),{match,seeds}=require('./match.cjs')
const hash=m=>require('node:crypto').createHash('sha256').update(JSON.stringify(m)).digest('hex')

test('H preserves F and E controls, opponent hashes, seating and separate policy graphs',()=>{
  for(const [i,seed] of seeds.entries()){
    const f=base.match(seed,i,'F'),e=base.match(seed,i,'E'),c=f.candidate
    assert.deepEqual(match(seed,i,'H0').modules,f.modules)
    assert.deepEqual(match(seed,i,'H1').modules,e.modules)
    for(let v=2;v<=8;v++){
      const r=match(seed,i,'H'+v)
      assert.equal(r.candidate,c)
      assert.deepEqual(r.world.terrain,f.world.terrain)
      for(const [j,p] of r.players.entries()){
        assert.equal(p.hash,hash(r.modules[j]))
        assert.deepEqual(p.spawn,f.players[j].spawn)
        if(j!==c)assert.deepEqual(r.modules[j],f.modules[j])
      }
      const m=r.modules[c]
      for(const [k,src] of Object.entries(f.modules[c]))assert.equal(m[k==='main'?'hf_main':k],src)
      const expected={...e.modules[c]}
      if(v===8)require('../f/risk.cjs').install(expected)
      for(const [k,src] of Object.entries(expected)){
        const text=m['he_'+k]
        for(const q of text.matchAll(/require(?:\.resolve)?\(['"](?:\.\/)?(\w+)['"]\)/g)){
          assert(q[1].startsWith('he_')&&Object.hasOwn(m,q[1]),q[1])
        }
        assert.equal(text.replaceAll('he_',''),src)
      }
    }
  }
  assert.throws(()=>match(seeds[0],0,'H9'),/unknown/)
})

function fixture(v){
  const r=match(seeds[0],0,'H'+v),c=r.candidate
  const room=r.world.rooms[r.players[c].room]
  const Game={rooms:{[room]:{controller:{level:1},energyCapacityAvailable:700}},time:555}
  const Memory={creeps:{v13e:{role:'w'}},v13e:{since:420,delivered:1234}}
  const main={exports:{}},calls=[]
  const load=k=>({loop(){calls.push(k)}})
  new Function('module','require','Game','Memory',r.modules[c].main)(main,load,Game,Memory)
  return (t,rcl=3,lines=[],unsafe=false)=>{
    Game.time=555+t
    Game.rooms[room].controller.level=rcl
    Memory.v13eStatus={ok:true,tick:Game.time-1,remote:{fleetD:lines},risk:{power:unsafe?30:0}}
    main.exports.loop()
    assert.equal(calls.length,1)
    assert.equal(calls.pop(),Memory.v21h.phase==='F'?'hf_main':'he_main')
    assert.equal(Memory.creeps.v13e.role,'w')
    assert.equal(Memory.v13e.delivered,1234)
    return Memory.v21h
  }
}
test('H2–H4 count completed ticks relative to match start, not shard time',()=>{
  for(const [j,n] of [6000,8000,10000].entries()){
    const step=fixture(2+j)
    assert.equal(step(0,1).phase,'F')
    assert.equal(step(n-1).phase,'F')
    assert.equal(step(n).phase,'E')
    assert.equal(step(n+1).switches,1)
  }
})
test('H5 and H6 latch the first RCL3 milestone even after downgrade',()=>{
  const a=fixture(5),b=fixture(6)
  for(const step of [a,b])assert.equal(step(0,2).phase,'F')
  assert.equal(a(3321,3).phase,'E')
  assert.equal(a(3322,2).phase,'E')
  assert.equal(b(3321,3).phase,'F')
  assert.equal(b(6320,4).phase,'F')
  const s=b(6321,4)
  assert.equal(s.rcl3,3321)
  assert.equal(s.at,6321)
  assert.equal(s.phase,'E')
})
const low={id:'a',capacity:350,goal:1000,cycle:200,work:3}
const recovered={...low,capacity:900}
test('H7 requires sustained shortfall on the same line and a profitable proposed truck',()=>{
  const step=fixture(7)
  for(let i=0;i<200;i++)assert.equal(step(i,3,[{...low,id:String(i%2)}]).phase,'F')
  assert.equal(step(200,3,[{...low,cycle:400}]).gain,700)
  for(let i=201;i<=400;i++)assert.equal(step(i,3,[{...low,cycle:400}]).phase,'F')
  assert.equal(step(401,3,[low]).gain,1750)
  assert.equal(step(402,3,[low],true).low,0)
  for(let i=403;i<602;i++)assert.equal(step(i,3,[low]).phase,'F')
  assert.equal(step(602,3,[low]).phase,'E')
  for(let i=603;i<1000;i++)assert.equal(step(i,3,[recovered]).phase,'E')
})
test('H8 stays on E until all active lines recover, then permits a later shortfall',()=>{
  const step=fixture(8)
  for(let i=0;i<200;i++)step(i,3,[low])
  for(let i=200;i<600;i++)assert.equal(step(i,3,[low,{...recovered,id:'b'}]).phase,'E')
  for(let i=600;i<949;i++)assert.equal(step(i,3,[recovered]).phase,'E')
  assert.equal(step(949,3,[recovered]).phase,'F')
  for(let i=950;i<1150;i++)step(i,3,[low])
  assert.equal(step(1150,3,[low]).switches,3)
})
