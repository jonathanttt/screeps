'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {compare}=require('./balance.cjs')
const each=fn=>[0,1,2,3].map(fn)
function game(rot){
  const players=each(i=>({version:'ABCD'[(i+rot)%4]}))
  const frame=tick=>({
    tick,scores:each(()=>({harvest:200,remoteHarvest:70,upgrades:23})),
    cost:each(()=>({spawn:50,build:5,repair:7,tower:3})),
    flow:players.map(({version},i)=>({delivered:10+(tick===100?(version==='A'?20:5)+i:0),
      inbound:50+(tick===100?(version==='A'?20:30)+i:0),outbound:tick===100&&version==='A'?5:0,transit:20})),
    ledger:each(()=>({liquid:200})),account:{sides:each(()=>({raidCost:2,escortCost:8}))}
  })
  return {players,frames:[frame(1),frame(50),frame(100)]}
}
test('compare equal physical seats, detect border credit reversal without changing the score',()=>{
  const games=each(game).reverse()
  const r=compare(games,'A','B',50,100)
  assert(r.flips)
  for(const x of r.seats){assert.equal(x.net,15);assert.equal(x.edgeNet,-15)}
  assert.equal(r.mean.upgrades,0)
  assert.throws(()=>compare([...games.slice(1),games[2]],'A','B',50,100))
  assert.throws(()=>compare(games,'A','B',0,100))
})
