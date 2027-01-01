'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {hash}=require('./fork-collect.cjs')
const {dir,jobs}=require('./watch-collect.cjs')
function inventory(units,mem){
  let work=0,capacity=0,cargo=0,miners=0,cars=0,fire=0
  for(const c of units){
    if(c.type!=='creep'||c.spawning)continue
    const m=mem.creeps[c.name]
    const parts=k=>c.body.filter(x=>x.type===k&&x.hits>0).length
    if(m?.role==='intercept')fire+=parts('ranged_attack')
    if(!m?.remote)continue
    if(m.role==='rm'){
      work+=parts('work')
      if(parts('work'))miners++
    }
    if(m.role==='rc'){
      cars++
      capacity+=parts('carry')*50
      cargo+=c.store?.energy||0
    }
  }
  const credited=mem.v13e.outposts.delivered
  assert(Number.isFinite(credited)&&credited>=0)
  return {credited,work,capacity,cargo,miners,cars,fire}
}
function report(){
  const field=require('./watch-field.json')
  return require('./watch-results.json').samples.map(s=>{
    const name=path.join(dir(s.index),'0')
    const raw=fs.readFileSync(name+'.json')
    assert.equal(hash(raw),s.digest)
    const meta=require(name+'.meta.json'),job=jobs[s.index]
    const db=JSON.parse(raw),read=n=>db.collections.find(c=>c.name===n).data
    const env=read('env')[0].data
    assert.equal(+env.gameTime,s.tick+1)
    const units=read('rooms.objects')
    const rows=job.roles.map((seat,i)=>{
      const k=meta.keys[seat]
      const mem=JSON.parse(env[k]),role=i===3?'實驗席':job.versions[i]
      const count=i===3?null:field.runs.filter(r=>r.index===s.index&&r.leader.split(' / ').includes(role)).length
      return {role,count,...inventory(units.filter(c=>c.user===k.split(':')[1]),mem)}
    })
    assert.equal(rows.slice(0,3).reduce((n,x)=>n+x.count,0),8)
    return {index:s.index,rows:[rows[3],...rows.slice(0,3)]}
  })
}
if(require.main===module){
  const data=report()
  require('./pool.cjs').saveOnce('watch-start.json',data)
  for(const r of data)console.log(r.index,...r.rows.map(s=>[s.role,s.count,s.credited,s.work,s.capacity,s.cargo,s.fire].join('/')))
}
module.exports={inventory,report}
