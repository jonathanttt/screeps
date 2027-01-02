'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {compile,hash}=require('./base.cjs')
const base=compile(),c7=require('./c7.cjs').release(),v22=require('./live22.cjs').release()
const root=path.join(__dirname,'scratch')
const versions={c6:{modules:base.modules,version:base.manifest.version},c7,v22}
const testFile=path.join(__dirname,'live22-results.json')
const snapshot=require('./current-85258744.json')
const sig=x=>hash(JSON.stringify(x))
function collect(){
  const out={tick:snapshot.tick,fixture:sig(snapshot),engine:require('@screeps/engine/package.json').version,versions:{},economy:{},siege:{}}
  for(const [name,{modules,version}] of Object.entries(versions)){
    const code=sig(modules)
    out.versions[name]={version,code}
    for(const scenario of name==='v22'?['ore','ready','finish']:['ore']){
      const r=require(path.join(root,'current-'+snapshot.tick+'-'+scenario,version+'-cold.json'))
      assert.equal(r.version,version)
      assert.equal(r.code,code)
      assert.equal(r.snapshot,snapshot.tick)
      assert.equal(r.engine,out.engine)
      assert.equal(r.limit,scenario==='ready'?1800:scenario==='finish'?2400:4800)
      assert(r.cpu.complete&&r.cpu.cpu.n===r.limit&&r.cpuLimit===20)
      const last=r.frames.at(-1)
      assert.equal(last.tick,r.limit)
      assert.equal(last.progress-snapshot.rows.find(o=>o.type==='controller'&&o.level).progress,last.upgrades)
      assert.equal(last.spawn,r.orders.reduce((s,o)=>s+o[3],0))
      assert.equal(last.afterSpawn,last.local+last.north+last.south-last.spawn)
      const info={cpu:r.cpu.cpu,over20:r.cpu.over20,startStock:r.startStock,first:r.first,
        frames:r.frames.filter(f=>f.tick===1||f.tick%600===0),orders:r.orders}
      if(scenario!=='ore')out[scenario]=info
      else out.economy[name]=info
    }
    if(name==='c7')continue
    const r=require(path.join(root,'siege-'+version,(name==='c6'?'BASE':'TEST')+'-siege-900.json'))
    assert.equal(r.engine,out.engine)
    assert.equal(r.code,code)
    assert.equal(r.frames.at(-1).tick,900)
    out.siege[name]={snapshot:r.snapshot,limit:r.limit,summary:r.summary}
  }
  return out
}
function check(report){
  assert.equal(report.fixture,sig(snapshot))
  for(const [k,v] of Object.entries(versions)){
    assert.equal(report.versions[k].version,v.version)
    assert.equal(report.versions[k].code,sig(v.modules))
  }
  const a=report.economy.c6.frames.at(-1),b=report.economy.v22.frames.at(-1)
  assert(a.tick===4800&&b.tick===4800&&b.south>b.pilot&&b.north>0&&b.afterSpawn>a.afterSpawn)
  assert(report.economy.v22.cpu.mean<20&&report.ready.frames.at(-1).oxygen>0)
  assert(report.finish.frames[0].construction===4900&&report.finish.frames.at(-1).oxygen>0)
  assert(b.loss<=a.loss&&b.stock>=2800)
  assert.equal(report.siege.v22.summary.towers.length,2)
  assert(report.siege.v22.summary.attackCost<=report.siege.c6.summary.attackCost)
}
function pack(report){
  check(report)
  const dir=path.join(root,v22.version,'V22.A')
  fs.mkdirSync(dir,{recursive:true})
  for(const [k,s] of Object.entries(v22.modules)){
    const file=path.join(dir,k+'.js')
    if(!fs.existsSync(file))fs.writeFileSync(file,s,{flag:'wx'})
    assert.equal(hash(fs.readFileSync(file)),hash(s))
  }
  assert.equal(fs.readdirSync(dir).length,Object.keys(v22.modules).length)
  console.log(v22.version,dir)
}
if(require.main===module){
  if(process.argv[2]==='report')fs.writeFileSync(testFile,JSON.stringify(collect(),null,2)+'\n')
  pack(JSON.parse(fs.readFileSync(testFile,'utf8')))
}
module.exports={collect,check,pack}
