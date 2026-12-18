'use strict'
// Design matrix only. Never invoke the two-player engine with these rows.
// Seat numbers are physical V9 board indices, not supported run.cjs IDs.
const assert=require('node:assert/strict')
const corners=[0,2,6,8],variants=['open','avoid','split','dynamic']
function schedule(seed=11989){
  assert(Number.isSafeInteger(seed)&&seed>0)
  const games=[],contrasts=[]
  for(const vacant of corners){
    const active=corners.filter(n=>n!==vacant)
    function add(tag,assign){
      const id=[seed,'vac'+vacant,tag].join('-')
      const seats=Object.fromEntries(corners.map(n=>[n,n===vacant?null:assign(n)]))
      games.push({id,seed,vacant,seats})
      return id
    }
    const contested=add('rush-all',()=> 'rush')
    const free=add('open-all',()=> 'open')
    for(const seat of active)for(const policy of variants){
      const test=add('focal'+seat+'-'+policy,n=>n===seat?policy:'rush')
      contrasts.push({seat,policy,test,contested,free})
    }
  }
  const lookup=new Map(games.map(g=>[g.id,g]))
  assert.equal(lookup.size,56)
  assert.equal(contrasts.length,48)
  for(const g of games)assert.equal(Object.values(g.seats).filter(Boolean).length,3)
  for(const {test,contested,free,seat} of contrasts){
    const g=lookup.get(test),c=lookup.get(contested),f=lookup.get(free)
    assert.equal(g.vacant,c.vacant)
    assert.equal(g.vacant,f.vacant)
    assert.deepEqual(corners.filter(k=>g.seats[k]!==c.seats[k]),[seat])
    assert.equal(f.seats[seat],'open')
  }
  for(const seat of corners)for(const mode of variants)
    assert.equal(contrasts.filter(c=>c.seat===seat&&c.policy===mode).length,3)
  return {status:'design-only',games,contrasts}
}
if(require.main===module){
  const d=schedule(+(process.argv[2]||11989))
  process.stdout.write(JSON.stringify(d,null,2)+'\n')
}
module.exports={schedule}
