'use strict'
// From experiments/universal21a: node v22/pressure/micro/publish.cjs ../../../pages-frontier
const fs=require('node:fs')
const path=require('node:path')
const zlib=require('node:zlib')
const crypto=require('node:crypto')
const assert=require('node:assert/strict')
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex')

function prepare(variant,source){
  source??=JSON.parse(fs.readFileSync(path.join(__dirname,'results',variant+'.json'),'utf8'))
  const {rooms,terrain,structures,units,frames,summary,orders,engine,limit,scenario,code}=source
  assert.equal(source.variant,variant)
  assert.equal(engine,'4.4.3')
  assert.equal(scenario,'siege')
  assert.equal(limit,900)
  assert.equal(frames.length,limit)
  assert.equal(rooms.length,2)
  assert.equal(terrain.length,2)
  assert(terrain.every(s=>s.length===2500))
  assert.deepEqual(frames[0].towers.map(t=>t[3]),[250,250])
  assert.equal(frames[0].stock,2883)
  for(const key of ['local','external','delivered','upgrades','attackDeaths','stock','bank','shots']){
    assert(Number.isFinite(summary[key]),key)
    assert.equal(summary[key],frames.at(-1)[key],key)
  }
  for(const [i,f] of frames.entries()){
    assert.equal(f.tick,i+1)
    assert(f.creeps.every(c=>units[c[0]]?.id===c[0] && rooms[c[1]] && (c[9]===-1 || orders[c[9]])))
    assert(f.towers.every(t=>t[3]>=0&&t[3]<=1000))
  }
  if(variant==='MICRO')assert(orders.some(o=>o.order==='flee'))
  // Only local integer indices are exposed. No actor names, target identifiers or Memory.
  const safeOrders=orders.map(({order,reason,reach,range,impact,cargo,kill,closing,damage,action,result,immediate})=>
    ({order,reason,reach,range,impact,cargo,kill,closing,damage,action,result,immediate}))
  const roster=units.map(({id,side,role,body,hitsMax,capacity,first,last})=>({id,side,role,body,hitsMax,capacity,first,last}))
  const data={variant,engine,limit,terrain,structures,units:roster,frames,orders:safeOrders}
  const bytes=zlib.gzipSync(JSON.stringify(data),{level:9})
  const digest=sha(bytes)
  const record={variant,code,file:variant.toLowerCase()+'.bin',bytes:bytes.length,sha:digest}
  return {data,bytes,record}
}

function publish(site){
  assert(site,'Supply the pages worktree')
  const races=['BASE','MICRO'].map(v=>prepare(v))
  assert.deepEqual(races[0].data.terrain,races[1].data.terrain)
  assert(races.reduce((n,r)=>n+r.bytes.length,0)<1e6,'Replay budget exceeded')
  const dest=path.resolve(site,'v22','micro')
  fs.mkdirSync(dest,{recursive:true})
  for(const {record,bytes} of races)fs.writeFileSync(path.join(dest,record.file),bytes)
  for(const file of ['index.html','style.css','app.js','map.js']){
    fs.copyFileSync(path.join(__dirname,'web',file),path.join(dest,file))
  }
  const manifest={engine:'4.4.3',scenario:'siege',limit:900,matches:races.map(r=>r.record)}
  if(fs.existsSync(path.join(__dirname,'../guard-results.json'))){
    const trial=require('../trials.cjs')
    const report=trial.report()
    manifest.guard=[...trial.arms,...trial.extra].map(arm=>{
      const {record,bytes}=prepare(arm,trial.read(arm,'standard'))
      assert.equal(record.code,report.rows.find(r=>r.arm===arm).code)
      fs.writeFileSync(path.join(dest,record.file),bytes)
      return record
    })
    if(fs.existsSync(path.join(__dirname,'../gate-results.json'))){
      const reports=require('../gate-report.cjs')
      const gate=reports.report()
      const roster=[...reports.roster]
      for(const key of ['traffic','rally','dispatch'])if(fs.existsSync(path.join(__dirname,'../'+key+'-results.json'))){
        const group=key==='dispatch'?require('../dispatch-report.cjs').report():reports.report(key)
        assert.deepEqual(group.schedule,gate.schedule)
        gate.rows.push(...group.rows)
        roster.push(...group.war.map(row=>row.arm))
      }
      function exportReplay(arm,key){
        const {record,bytes}=prepare(arm,trial.read(arm,key))
        assert.equal(record.code,gate.rows.find(r=>r.arm===arm&&r.trial===key).code)
        if(key!=='standard')record.file=arm.toLowerCase()+key+'.bin'
        fs.writeFileSync(path.join(dest,record.file),bytes)
        return record
      }
      for(const arm of roster)if(!manifest.guard.some(r=>r.variant===arm))manifest.guard.push(exportReplay(arm,'standard'))
      manifest.early=roster.map(a=>exportReplay(a,'early'))
      if(fs.existsSync(path.join(__dirname,'../blind-results.json'))){
        const blind=require('../blind-report.cjs').report()
        gate.rows.push(...blind.rows)
        manifest.sudden=blind.war.map(a=>exportReplay(a.arm,'sudden'))
        if(fs.existsSync(path.join(__dirname,'../split-results.json'))){
          const split=require('../split-report.cjs').report()
          gate.rows.push(...split.rows)
          manifest.sudden.push(exportReplay('VRelay','sudden'))
          for(const arm of ['VRelay','Shield']){
            manifest.guard.push(exportReplay(arm,'standard'))
            manifest.early.push(exportReplay(arm,'early'))
          }
        }
      }
    }
  }
  fs.writeFileSync(path.join(dest,'manifest.json'),JSON.stringify(manifest,null,2)+'\n')
  return manifest
}
if(require.main===module)console.log(publish(process.argv[2]))
module.exports={prepare,publish}
