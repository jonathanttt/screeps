'use strict'
// Post-hoc follow-up only. Original races are read from the published V14
// manifest and never rewritten. --verify works without private run files.
const assert=require('node:assert/strict')
const fs=require('node:fs'),z=require('node:zlib'),path=require('node:path')
const {sha,moduleDigest,gitHash}=require('../v13/pack.cjs')
const v=require('./blind-verify.cjs'),lines=require('./lines.cjs')
const windowEnd=25000
function measure(r,i){
  const home=r.players[i].room
  const frames=r.frames.filter(f=>f.tick<=windowEnd&&f.tick%50===0)
  assert.equal(frames.length,windowEnd/50,'Need a common window')
  const stock=frames.map(f=>f.rooms[home].piles.reduce((n,[x,y,k])=>
    n+(r.coords[home].some(([a,b])=>Math.max(Math.abs(x-a),Math.abs(y-b))<=1)?k:0),0))
  const s=frames.at(-1).scores[i]
  const {dryTicks,stationTicks}=r.samples.find(x=>x.tick===windowEnd).logistics[i].starvation
  assert(dryTicks>=0&&dryTicks<=stationTicks&&stationTicks>0)
  return {backlog:stock.reduce((a,b)=>a+b,0)/stock.length,peak:Math.max(...stock),dryTicks,stationTicks,
    harvested:s.harvested,homeHarvest:s.harvested-s.remoteHarvest,returned:s.returned,
    spent:s.spent,reserveTicks:s.reserveTicks,upgrades:s.upgrades,spawnAndExtensions:s.bank+s.stored,
    carried:s.carried,build:s.build,repair:s.repair,rcl5:r.players[i].milestones.rcl5??null}
}
function candidate(r,seed,ref){
  assert.equal(r.version,'lines')
  const exp=lines.prepare(seed,'open','lines')
  const hashes=exp.modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,code])=>[k,sha(code)])))
  assert.deepEqual(r.moduleHashes,hashes,'Trial module mismatch')
  const origin=require('./plan.cjs').prepare(seed,'open','v14b')
  for(const [i,m] of exp.modules.entries()){
    assert.notEqual(m.adaptive,origin.modules[i].adaptive)
    assert.deepEqual({...m,adaptive:m.adaptive.replace(lines.to,()=>lines.from)},origin.modules[i])
  }
  // The original validator checks the world, spawn, options, controller ledger,
  // game version, player identity, events and stop time against the locked plan.
  const meta=v.validate({...r,version:'v14b',moduleHashes:ref.moduleHashes},seed,'v14b')
  return {...meta,blind:false,label:'依積貨選礦',moduleHash:moduleDigest(exp.modules)}
}
function bundle(dir,verify=false){
  const load=f=>fs.readFileSync(path.join(dir,f))
  const read=f=>JSON.parse(load(f))
  const manifest=read('manifest.json'),existing=verify?read('lines.json'):null
  const result={},rows=[]
  for(const seed of lines.trials){
    const entry=manifest[seed].v14
    assert(entry.blind)
    const raw=load(entry.path)
    assert.equal(entry.hash,gitHash(raw))
    const ref=JSON.parse(z.gunzipSync(raw))
    const check=v.validate(ref,seed,'v14b')
    for(const k of Object.keys(check))assert.deepEqual(entry[k],check[k])
    let r,bin
    if(verify){
      bin=load(existing[seed].candidate.path)
      r=JSON.parse(z.gunzipSync(bin))
    }else{
      const t=JSON.parse(fs.readFileSync(v.logfile(seed,'lines')))
      assert.equal(t.variant,'lines')
      r={...v.replay({...t,variant:'v14b'}),version:'lines'}
      bin=z.gzipSync(JSON.stringify(r),{level:7})
    }
    const meta=candidate(r,seed,ref)
    assert.equal(check.worldHash,meta.worldHash)
    const hash=gitHash(bin),file=seed+'-v14-'+hash.slice(0,10)+'.bin'
    if(!verify&&!fs.existsSync(path.join(dir,file)))fs.writeFileSync(path.join(dir,file),bin,{flag:'wx'})
    assert.equal(gitHash(load(file)),hash)
    const group=result[seed]={original:{...entry,blind:false,label:'原調度'},
      candidate:{...meta,path:file,hash,size:bin.length}}
    for(const [key,race] of [['original',ref],['candidate',r]]){
      group[key].at25=[0,1].map(i=>measure(race,i))
      group[key].at25.forEach((data,i)=>rows.push({seed,version:race.version,side:i?'SE':'NW',...data}))
    }
  }
  const csv=[Object.keys(rows[0]).join(','),...rows.map(row=>Object.values(row).join(','))].join('\n')+'\n'
  if(verify){assert.deepEqual(result,existing);assert.equal(load('lines.csv').toString(),csv)}
  else {
    fs.writeFileSync(path.join(dir,'lines.json'),JSON.stringify(result,null,2)+'\n')
    fs.writeFileSync(path.join(dir,'lines.csv'),csv)
    bundle(dir,true)
  }
  if(verify)console.log(csv.trim())
}
if(require.main===module)bundle(path.resolve(process.argv[2]),process.argv.includes('--verify'))
module.exports={measure,bundle,candidate}
