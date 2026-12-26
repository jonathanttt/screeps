'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {match,verifyPair,key,hash}=require('./match.cjs')
const {stats}=require('./score.cjs')
const {observe}=require('./run.cjs')
const seed=395811771
const snapshot=(rotation,leg,x,y)=>{
  const r=match(seed,rotation,leg,x,y)
  assert.equal(r.candidate,r.league.roles[0])
  assert.equal(r.pressure,false)
  for(const [j,seat] of r.league.roles.entries()){
    const v=[x,y,'Counter+'][j],p=r.players[seat],m=r.modules[seat]
    assert.equal(p.version,v)
    assert.equal(p.hash,hash(m))
    assert(m.localSight&&m.main.includes("require('localSight')"))
    assert(!m.plan)
    if(['A','B'].includes(v))assert(m.desk)
    for(const [file,code] of Object.entries(m)){
      const lines=code.split('\n').filter(s=>!s.includes("'[V21.A "))
      assert(!/\b(?:West|East|North|V10|V18\.C|V21\.A|Counter\+)\b/.test(lines.join('\n')),file)
    }
  }
  return {seed,rotation,players:r.players,terrain:r.world.terrain,league:r.league}
}
test('all rotations are physical seat swaps with one unchanged third player',()=>{
  let reference
  for(let rotation=0;rotation<3;rotation++){
    const a=snapshot(rotation,0,'B','A'),b=snapshot(rotation,1,'B','A')
    verifyPair(a,b)
    reference??=a.league.normalized
    assert.deepEqual(a.league.normalized,reference)
  }
})
test('O, P and V22 can be incumbents and A can move from challenger to incumbent',()=>{
  let promoted
  for(const y of ['O','P','V22']){
    const a=snapshot(1,0,'A',y)
    promoted??=a.league.normalized[0]
    assert.equal(a.league.normalized[0],promoted)
  }
  assert.equal(snapshot(2,1,'B','A').league.normalized[1],promoted)
  assert.throws(()=>key('A','V10',0))
  assert.throws(()=>key('P','P',1))
  assert.throws(()=>key('../A','O',0))
})
test('HEAL charged once per body, regardless of role and seat',()=>{
  const league={roles:[1,2,0]},capture=observe(league),result={limit:50}
  const C={BODYPART_COST:{move:50,heal:250}}
  const all=[0,1,2].map(i=>({_id:'c'+i,type:'creep',i,spawning:true,body:[{type:'heal'},{type:'move'}]}))
  for(const tick of [1,50]){
    const switchI={}
    capture({tick,result,mem:[{},{},{}],switchI,all,owner:o=>o.i,C})
    assert.deepEqual(switchI.league.map(s=>s.parts),all.map(()=>({move:50,heal:250})))
  }
})
test('partial runs do not count',()=>assert.throws(()=>stats({engine:'4.4.3',complete:false})))
