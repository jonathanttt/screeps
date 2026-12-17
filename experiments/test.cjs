// Check the latest completed benchmark without overwriting the user's output.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const crypto=require('node:crypto')
process.chdir(__dirname)
const latest=fs.readdirSync('results').sort().reverse().find(d=>fs.existsSync(path.join('results',d,'ridge-logfix.json')) && fs.existsSync(path.join('results',d,'report.html')))
assert(latest,'Run Compare.cmd first')
const dir=path.join('results',latest)
const load=(scenario,v)=>JSON.parse(fs.readFileSync(path.join(dir,scenario+'-'+v+'.json'),'utf8'))
for(const s of ['plain','ridge','cold']){
  const old=load(s,'original'), fixed=load(s,'v1')
  const versions=s==='cold'?[old,fixed]:[old,fixed,load(s,'logfix')]
  for(const r of versions){
    assert.deepEqual(r.memory,old.memory)
    assert.equal(r.terrain,old.terrain)
    assert.equal(r.stats.tick,old.stats.tick)
    assert.equal(r.frames.at(-1).tick,r.stats.tick)
    assert.equal(r.stats.supplied<=r.stats.harvested,true)
    for(const field of ['harvested','upgrades','errors','retirements','spawnOrders']){
      assert(r.frames.every((f,i,all)=>i===0||all[i-1][field]<=f[field]))
    }
    const modules=require('./modules.cjs').loadModules(r.version)
    assert.equal(crypto.createHash('sha256').update(JSON.stringify(modules)).digest('hex'),r.hash,'Strategies changed since run')
  }
  assert.equal(fixed.stats.errors,0,fixed.firstError||s)
  assert(fixed.stats.harvested>0)
  if(s==='cold'){
    assert.equal(old.stats.harvested,0)
    assert.match(old.firstError,/source.manager/)
  }else if(old.stats.tick>=5000){
    assert.match(old.firstError,/console.error/)
    assert(fixed.milestones.rcl2)
    assert(fixed.lastHarvest>4500)
    assert.equal(fixed.stats.retirements,3)
  }
}
console.log('Benchmark checks passed:',dir)
