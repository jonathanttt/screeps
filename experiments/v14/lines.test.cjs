'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const lines=require('./lines.cjs')
const {prepare}=require('./plan.cjs')
const {sample}=require('./energy.cjs')
function score(level=3,k=300,j=0) {
  const local=[{resourceType:'energy',amount:k,pos:{inRangeTo:()=>true}},
    {resourceType:'energy',amount:1000,pos:{inRangeTo:()=>false}},
    {resourceType:'H',amount:1000,pos:{inRangeTo:()=>true}}]
  const scoreFor=new Function('allocation','scale','reservedNow','m','controller','E','piles','FIND_DROPPED_RESOURCES',lines.to+'\nreturn rank')
  const rank=scoreFor([12],{targetCarry:()=>12},false,{field:0},{level},'energy',j?[]:local,106)
  return rank({f:{i:0,j},src:{energy:50,room:{find:()=>local}},stored:0})
}
test('RCL 2, ordinary loads and non-energy piles do not change the target',()=>{
  assert.equal(score(2,9999),1)
  assert.equal(score(3,300),1)
  assert.equal(score(4,0),1)
})
test('one added share per 75 energy up to 18 shares, for visible local and remote deposits',()=>{
  assert.equal(score(3,375),12/13)
  assert.equal(score(4,750,1),12/18)
  assert.equal(score(3,9999),12/30)
})
test('each trial starts from identical world, players and code except for the return allocation',()=>{
  for(const seed of lines.trials){
    const a=prepare(seed,'open','v14b'),b=lines.prepare(seed,'open','lines')
    assert.deepEqual(a.world,b.world)
    assert.deepEqual(a.players,b.players)
    for(const mod of b.modules)mod.adaptive=mod.adaptive.replace(lines.to,()=>lines.from)
    assert.deepEqual(a.modules,b.modules)
  }
  assert.throws(()=>lines.prepare(815727,'open','lines'))
})
test('inventory excludes ground energy, cumulative harvest and other players',()=>{
  const r={players:[{room:0}],coords:[[[1,1],[2,2]]]}
  const f={tick:5000,rooms:[{piles:[[1,2,50],[8,8,8]],structures:[[2,3,'extension',0,10]],
    dots:[[2,4,5,37,0],[2,5,5,25,1]]}],scores:[{harvested:10000,bank:280,stored:10,carried:37}]}
  const data=sample(r,f,0)
  assert.equal(data.ownedEnergy,327)
  assert.equal(data.homeSourcePiles,50)
  assert.equal(data.homeOtherPiles,8)
})
