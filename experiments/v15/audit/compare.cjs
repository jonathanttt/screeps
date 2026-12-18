'use strict'
// node compare.cjs <gh-pages-root> [--runs <experiments/v14/runs>] [--write]
// The original V14 (without relief) is not in the public V14 player. Its
// completion times are available in the frozen strategy selection table.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const vm=require('node:vm')
const z=require('node:zlib')
const {sha,gitHash,moduleDigest}=require('../../v13/pack.cjs')
const v13=require('../../v13/plan.cjs')
const v14=require('../../v14/plan.cjs')
const {spec,validate,replay}=require('../../v14/blind-verify.cjs')
const {advise}=require('./guard.js')
const versions=['v13range','v14','v14b']
const sum=a=>a.reduce((s,x)=>s+x,0)
const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))
const frame=(race,t)=>race.frames.find(f=>f.tick===t)
const side=i=>i?'SE':'NW'
const round=x=>Number(x.toFixed(2))
const load=file=>JSON.parse(fs.readFileSync(file))
const at=(dir,f)=>path.join(dir,f)
const assigned=(seed,version)=>(version==='v13range'?v13:v14).prepare(seed,'open',version)

function selection(){
  const rows=fs.readFileSync(path.resolve(__dirname,'../../v14/selection.csv'),'utf8').trim().split(/\r?\n/)
  const header=rows.shift().split(',')
  return rows.map(row=>Object.fromEntries(row.split(',').map((v,k)=>[header[k],v])))
}
function unpack(site,seed,entry,version,game){
  const folder=version==='v13range'?'v13':'v14'
  const file=path.join(site,folder,path.basename(entry.path))
  const bin=fs.readFileSync(file)
  assert.equal(entry.hash,gitHash(bin))
  assert.equal(entry.size,bin.length)
  const race=JSON.parse(z.gunzipSync(bin))
  assert.equal(race.version,version)
  assert.equal(race.seed,seed)
  for(const k of ['engine','processor','mode','limit'])assert.equal(race[k],spec[k])
  assert.equal(entry.moduleHash,moduleDigest(game.modules))
  const digest=sha(JSON.stringify([race.rooms,race.terrain,race.controllers,race.coords,race.exits,
    race.players.map(p=>[p.room,p.spawn,p.target])]))
  assert.equal(entry.worldHash,digest)
  for(const k of ['rooms','terrain','controllers','coords','exits'])assert.deepEqual(race[k],game.world[k])
  assert.deepEqual(race.moduleHashes,game.modules.map(m=>
    Object.fromEntries(Object.entries(m).map(([k,code])=>[k,sha(code)]))))
  assert.equal(race.players.length,2)
  for(const [i,p] of race.players.entries()){
    assert.equal(p.room,i?8:0)
    assert.deepEqual(p.spawn,game.players[i].spawn)
    assert.equal(p.target,game.players[i].target)
    const first=race.frames.find(f=>f.scores[i].rcl>=5)?.tick??null
    assert.equal(first,p.milestones.rcl5??null)
    assert.equal(first,entry.summary[i].rcl5)
  }
  const times=race.frames.filter(f=>f.tick%50===0).map(f=>f.tick)
  assert.deepEqual(times,Array.from({length:Math.floor(race.end/50)},(_,i)=>50*(i+1)))
  return race
}
function snapshot(race,f,i){
  const p=race.players[i],room=f.rooms[p.room],ctrl=race.controllers[p.room]
  const dots=room.dots.filter(d=>d[4]===i)
  const workers=dots.filter(d=>d[0]===3)
  const station=workers.filter(d=>distance(d.slice(1),ctrl)<=3)
  const s=f.scores[i]
  return {
    tick:f.tick,upgrades:s.upgrades,spent:s.spent,pool:s.bank+s.stored,
    workers:workers.length,station:station.length,dry:station.filter(d=>!d[3]).length,
    trucksAtSpawn:dots.filter(d=>[1,4].includes(d[0])&&distance(d.slice(1),p.spawn)<=2).length,
    atController:sum(room.piles.filter(x=>distance(x,ctrl)<=3).map(x=>x[2])),
    backlog:sum(room.piles.filter(x=>race.coords[p.room].some(c=>distance(x,c)<=1)).map(x=>x[2]))
  }
}
function record(race,i){
  const m=race.players[i].milestones
  const f=frame(race,25000),s=f.scores[i]
  const data=race.frames.filter(f=>f.tick%50===0&&f.tick<=25000).map(f=>snapshot(race,f,i))
  assert.equal(data.length,500)
  const total=k=>sum(data.map(x=>x[k]))
  const mean=k=>round(total(k)/data.length)
  return {rcl5:m.rcl5??null,reserved:m.reserved??null,up:s.upgrades,
    home:s.harvested-s.remoteHarvest,remote:s.remoteHarvest,returned:s.returned,
    trips:s.trips,load:s.trips?round(s.returned/s.trips):null,spent:s.spent,
    backlog:mean('backlog'),station:mean('station'),
    dryPct:total('station')?round(100*total('dry')/total('station')):null,
    workersWithEnergy:round((total('station')-total('dry'))/data.length)}
}
function pause(race,i){
  let last,start,longest={ticks:0,from:null,to:null}
  for(const f of race.frames){
    if(f.tick<10000||f.tick%50!==0||f.tick>(race.players[i].milestones.rcl5??race.end))continue
    if(f.scores[i].upgrades!==last){
      last=f.scores[i].upgrades
      start=f.tick
    }else if(f.tick-start>longest.ticks){
      longest={ticks:f.tick-start,from:start,to:f.tick}
    }
  }
  return longest
}
// Execute only local generated source. Reconstruct the same inputs as the
// adaptive field() calculation, then run the three actual targetCarry() rules.
// This isolates the numeric effect of one decision, not the effect on RCL time.
function goals(game,i,fleet,reserved){
  const src=game.modules[i],P=game.players[i],ctrl=P.controllers[0]
  const memory={fleet14:structuredClone(fleet)}
  function local(k){
    assert(['scale','fleet','backlog'].includes(k))
    const module={exports:{}}
    vm.runInNewContext(src[k],{module,Memory:memory,RESOURCE_ENERGY:'energy',require:local})
    return module.exports
  }
  const scale=local('scale')
  return [0,1,2,3].map(i=>{
    const j=i>>1,weight=P.costs[i]
    const gate=j?P.fieldGates[i][0].slice(1,3):null
    const delivery=j?weight+distance(ctrl,gate)-distance(P.spawn,gate):
      Math.max(distance(P.coords[j][i%2],ctrl)-3,weight-P.costs[4])
    return scale.targetCarry({i,j,weight,delivery},reserved)
  })
}
function diagnose(seed,games,ref,chosen){
  const i=0,t=29000
  const span=pause(chosen,i)
  assert(span.from<=t&&span.to>=t)
  const report={seed,side:side(i),tick:t,span}
  for(const race of [ref,chosen]){
    const start=frame(race,span.from).scores[i],end=frame(race,span.to).scores[i]
    const early=frame(race,4000).scores[i],m=race.players[i].milestones
    report[race.version]={...snapshot(race,frame(race,t),i),
      early:{mine0At650:frame(race,650).scores[i].mine0,rcl2:m.rcl2,rcl3:m.rcl3,
        returnedAt4000:early.returned,upgradesAt4000:early.upgrades,reserved:m.reserved},
      spanUpgradeGain:end.upgrades-start.upgrades,spanSpawnCost:end.spent-start.spent}
  }
  const sample=chosen.samples.find(x=>x.tick===t).logistics[i]
  const fleet=sample.fleet14,near=fleet[0]
  const reserved=frame(chosen,t).rooms[chosen.players[i].target].holder===i
  const targets=Object.fromEntries(versions.map(v=>[v,goals(games[v],i,fleet,reserved)]))
  assert.deepEqual(targets.v14b,[0,1,2,3].map(n=>fleet[n].goal))
  const {samples,queue,cycle,adjust,relief,stranded}=near
  const input={open:true,base:targets.v13range[0],regular:targets.v14[0],
    expanded:targets.v14b[0],samples,queue,upgraders:report.v14b.workers}
  // Evaluate an earlier sample with no look-ahead or knowledge of which
  // variant eventually won. This is a replay inspection, not another match.
  const before=27000
  const earlier=frame(chosen,before),f0=chosen.samples.find(x=>x.tick===before).logistics[i].fleet14
  const active=earlier.rooms[chosen.players[i].target].holder===i
  const [base,regular,expanded]=versions.map(v=>goals(games[v],i,f0,active)[0])
  assert.equal(expanded,f0[0].goal)
  const then={open:true,base,regular,expanded,samples:f0[0].samples,queue:f0[0].queue,
    upgraders:snapshot(chosen,earlier,i).workers}
  const earlierCheck={tick:before,...then,...advise(then)}
  const opening=chosen.samples.find(x=>x.tick===1000).logistics[i].roi.sources
  const maskAt500=chosen.samples.find(x=>x.tick===500).logistics[i].roi.mask
  const dispatch={open2:opening[2].opened,open3:opening[3].opened,maskAt500}
  return {...report,dispatch,earlierCheck,nearMine:{samples,queue,cycle,adjust,relief,stranded},reserved,targets,
    guardAssumingNoPending:advise({...input,pending:false}),
    guardAssumingPending:advise({...input,pending:true})}
}
function audit(site,runs){
  const manifest=load(at(site,'v14/manifest.json')),old=load(at(site,'v13/manifest.json'))
  const controls=selection(),rows=[]
  let caseStudy
  for(const seed of spec.seeds){
    const {v13range:a,v14:b}=manifest[seed]
    assert.equal(b.blind,false)
    assert.equal(a.hash,old[seed].v13range.hash)
    assert.equal(a.worldHash,b.worldHash)
    const games=Object.fromEntries(versions.map(v=>[v,assigned(seed,v)]))
    const ref=unpack(site,seed,a,'v13range',games.v13range)
    const chosen=unpack(site,seed,b,'v14b',games.v14b)
    const base=controls.filter(x=>Number(x.seed)===seed&&x.variant==='v14')
    assert.deepEqual(base.map(x=>x.side),['NW','SE'])
    for(const row of base){
      assert.equal(row.worldHash,a.worldHash)
      assert.equal(row.moduleHash,moduleDigest(games.v14.modules))
    }
    if(runs){
      for(const version of ['v14','v14b']){
        const src=fs.readFileSync(at(runs,version+'/results/'+seed+'-open.json'))
        const data=replay(JSON.parse(src)),meta=validate(data,seed,version)
        assert.equal(meta.worldHash,a.worldHash)
        if(version==='v14b'){
          assert.equal(sha(src),b.sourceHash)
          assert.deepEqual(data,chosen)
        }else assert.deepEqual(meta.summary.map(x=>x.rcl5),base.map(x=>Number(x.rcl5)||null))
      }
    }
    for(const i of [0,1]){
      const l=record(ref,i),r=record(chosen,i)
      const row={seed,side:side(i),steps:b.controllerSteps,
        rcl5_v13range:l.rcl5,rcl5_v14:Number(base[i].rcl5)||null,rcl5_v14b:r.rcl5,
        delta:l.rcl5&&r.rcl5?r.rcl5-l.rcl5:null}
      for(const key of Object.keys(l).slice(1)){
        row[key+'_v13range']=l[key]
        row[key+'_v14b']=r[key]
      }
      rows.push(row)
    }
    if(seed===906579)caseStudy=diagnose(seed,games,ref,chosen)
  }
  const paired=rows.filter(r=>r.delta!==null)
  const change=list=>round(100*sum(list.map(r=>(r.rcl5_v14b??spec.limit)-(r.rcl5_v13range??spec.limit)))/
    sum(list.map(r=>r.rcl5_v13range??spec.limit)))
  const totals={bothFinished:paired.length,faster:paired.filter(r=>r.delta<0).length,
    slower:paired.filter(r=>r.delta>0).length,recovered:rows.filter(r=>!r.rcl5_v13range&&r.rcl5_v14b).length,
    pairedTimePct:change(paired),cappedTimePct:change(rows)}
  return {rows,totals,caseStudy}
}
if(require.main===module){
  const [site,...args]=process.argv.slice(2)
  assert(site,'Supply the root of a gh-pages checkout')
  const idx=args.indexOf('--runs')
  if(idx>=0)assert(args[idx+1]&&!args[idx+1].startsWith('--'))
  const {rows,totals,caseStudy}=audit(site,idx>=0?args[idx+1]:null)
  const csv=[Object.keys(rows[0]).join(','),...rows.map(r=>Object.values(r).join(','))].join('\n')+'\n'
  const json=JSON.stringify({totals,caseStudy},null,2)+'\n'
  for(const [key,value] of [['paired.csv',csv],['case.json',json]]){
    const file=at(__dirname,key)
    if(args.includes('--write'))fs.writeFileSync(file,value)
    else assert.equal(fs.readFileSync(file,'utf8').replaceAll('\r\n','\n'),value)
  }
  console.log(json.trim())
}
module.exports={audit,snapshot,pause}
