'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {hash}=require('./base.cjs')
const read=name=>JSON.parse(fs.readFileSync(path.join(__dirname,'scratch','outpost',name+'.json')))
function report(){
  const prior=require('./c7.cjs').release(),test=require('./c8.cjs').release()
  const short=require('./c8-pack.cjs').verify(test,read)
  const follow=[prior,test].map(candidate=>{
    const d=read(candidate.version+'-4000-cold')
    assert.equal(d.code,hash(JSON.stringify(candidate.modules)))
    assert.equal(d.engine,'4.4.3')
    assert.equal(d.version,candidate.version)
    assert.equal(d.scenario,'cold')
    assert.equal(d.route,'E53N16')
    assert.equal(d.limit,4000)
    assert.equal(d.frames.length,81)
    for(const [i,f] of d.frames.entries()){
      assert.equal(f.tick,i*50||1)
      const paid=d.orders.filter(o=>o[0]<=f.tick).reduce((v,o)=>v+o[3],0)
      assert.equal(f.spawn,paid)
      assert.equal(f.afterSpawn,f.local+f.north+f.south-paid)
      assert(f.extensions>=8&&f.extensions<=12)
    }
    const large=d.orders.filter(o=>o[3]>700)
    assert(large.every(o=>o[1]==='u'&&[800,900].includes(o[3])))
    const first800=d.frames.find(f=>f.capacity>=800)?.tick
    return {version:d.version,engine:d.engine,code:d.code,first:d.first,first800,large,
      snapshots:d.frames.filter(f=>[1800,2500,3000,4000].includes(f.tick))}
  })
  return {short,follow}
}
if(require.main===module){
  const data=report()
  fs.writeFileSync(path.join(__dirname,'c8-results.json'),JSON.stringify(data,null,2)+'\n')
  for(const x of data.follow)console.log(x.version,x.first800,x.large,x.snapshots.at(-1))
}
module.exports={report}
