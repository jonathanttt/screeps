'use strict'
// node experiments/v14/blind-verify.cjs <bundle> [--raw]
// Default verification needs the packed files and source, not the original runs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const {prepare}=require('./plan.cjs')
const {stations}=require('../v11/plan.cjs')
const {gitHash,sha,moduleDigest}=require('../v13/pack.cjs')
const labels={v14:'V14 預測補給',v14b:'V14 積貨調度'}
const spec=require('./training-seeds.json')
const blind=fs.existsSync(path.join(__dirname,'blind-seeds.json'))?require('./blind-seeds.json'):null
if(blind)require('./draw.cjs').check(blind)
const {seeds,variants,limit,successBefore}=spec
const cumulative=[0,0,200,45200,180200,585200,1800200,5445200]
const logfile=(seed,version)=>path.join(__dirname,'runs',version,'results',seed+'-open.json')
const number=(n,key)=>assert(Number.isSafeInteger(n)&&n>=0,'Invalid '+key+': '+n)
const sideNames=['NW','SE']
const counters=['flowMoves','relays','relayEnergy','dockLoads','scaledSpawns','extCharged']

function checkSpec(){
  assert.deepEqual(seeds,[833826,780857,150609,906579])
  assert.equal(new Set(seeds).size,4)
  for(const s of seeds)assert(Number.isSafeInteger(s)&&s>=100000&&s<1000000)
  assert.deepEqual(variants,['v14'])
  assert.equal(spec.mode,'open');assert.equal(spec.goal,5)
  assert.equal(limit,40000);assert.equal(successBefore,30000)
  assert.equal(spec.engine,'4.3.4');assert.equal(spec.processor,'4.4.3')
}
checkSpec()

// Preserve player identities, coordinates, events and samples. The V13 viewer
// needs only the occupation code, not the full name of each individual.
function replay(result){
  const {variant:version,samples,seed,engine,processor,mode,limit,moduleHashes,
    terrain,controllers,rooms,coords,exits,frames,players,end,logistics}=result
  const sites=[]
  for(const [side,p] of prepare(seed,'open',version).players.entries()){
    for(const h of stations(p))sites.push({room:side?8:0,side,kind:'gate',...h.gate})
  }
  for(const f of frames)for(const room of f.rooms)for(const d of room.dots){
    const n=d[0]
    assert.equal(typeof n,'string')
    d[0]=n.startsWith('rc')?1:n.startsWith('rm')?2:/^[uw]/.test(n)?3:n.startsWith('c')?4:n.startsWith('m')?5:0
  }
  return {seed,version,samples,engine,processor,mode,limit,moduleHashes,terrain,controllers,rooms,coords,exits,
    frames,players,end,logistics,sites}
}

function checkFrames(r){
  assert(r.frames.length>0)
  assert.equal(r.frames[0].tick,1)
  assert.equal(r.frames.at(-1).tick,r.end)
  const frames=new Map(),downgrades=[[],[]]
  let last
  for(const f of r.frames){
    const t=f.tick
    assert(Number.isSafeInteger(t)&&t>(last?.tick||0)&&t<=r.end,'Invalid tick '+t)
    assert.equal(f.rooms.length,9);assert.equal(f.scores.length,2)
    const living=[0,0]
    for(const room of f.rooms){
      for(const [type,x,y,energy,i] of room.dots){
        assert(i===0||i===1)
        number(type,'role');number(x,'x');number(y,'y');number(energy,'energy')
        assert(type<=5&&x<50&&y<50)
        living[i]++
      }
    }
    for(const [i,s] of f.scores.entries()){
      assert.equal(s.tick,t)
      assert(Number.isInteger(s.rcl)&&s.rcl>0&&s.rcl<cumulative.length)
      number(s.progress,'progress')
      const prev=last?.scores[i]
      for(const k of ['upgrades','harvested','remoteHarvest','mine0','mine1','returned','spent','reserveTicks']){
        number(s[k],k)
        if(prev)assert(s[k]>=prev[k],k+' decreased at T'+t)
      }
      const loss=s.downgradeLoss===undefined?0:s.downgradeLoss
      number(loss,'downgradeLoss')
      assert(loss>=(prev?.downgradeLoss||0),'downgradeLoss decreased at T'+t)
      const lost=loss-(prev?.downgradeLoss||0)
      if(lost||(prev&&prev.rcl>s.rcl)){
        assert.equal(prev?.rcl,s.rcl+1,'Invalid downgrade at T'+t)
        const cost=cumulative[s.rcl+1]-cumulative[s.rcl]
        assert.equal(lost,cost-Math.round(cost*0.9),'Wrong downgrade loss at T'+t)
        downgrades[i].push({tick:t,level:s.rcl,loss:lost})
      }
      assert.equal(s.upgrades,cumulative[s.rcl]+s.progress+loss,'controller mismatch at T'+t)
      assert.equal(s.mine0+s.mine1,s.remoteHarvest)
      assert(s.remoteHarvest<=s.harvested&&s.reserveTicks<=t)
      assert.equal(s.alive,living[i])
    }
    frames.set(t,f)
    last=f
  }
  for(let t=50;t<=r.end;t+=50)assert(frames.has(t),'Missing T'+t+' observation')
  r.players.forEach((p,i)=>assert.deepEqual(p.downgrades||[],downgrades[i],sideNames[i]+' downgrade event list'))
  return frames
}

function summarize(r){
  const frames=checkFrames(r)
  const summary=r.players.map(({milestones:m,stats},i)=>{
    assert.deepEqual(stats,r.frames.at(-1).scores[i])
    for(const level of [2,3,4,5]){
      const first=r.frames.find(f=>f.scores[i].rcl>=level)?.tick??null
      assert.equal(m['rcl'+level]??null,first,sideNames[i]+' RCL '+level+' first arrival')
    }
    for(const key of counters)number(r.logistics[i][key],key)
    const a=frames.get(25000)?.scores[i],b=frames.get(successBefore)?.scores[i]
    const {starvation:q,roi}=r.logistics[i]
    for(const k of ['dryTicks','stationTicks','priorityTrips','drops'])number(q[k],k)
    assert(q.stationTicks>=q.dryTicks)
    assert.equal(roi.net,roi.returned-roi.fleet-roi.claims)
    return {stationTicks:q.stationTicks,dryTicks:q.dryTicks,priorityTrips:q.priorityTrips,drops:q.drops,
      roiNet:roi.net,roiReturned:roi.returned,roiFleet:roi.fleet,roiClaims:roi.claims,
      rcl3:m.rcl3??null,rcl4:m.rcl4??null,rcl5:m.rcl5??null,
      up25:a?.upgrades??null,home25:a?a.harvested-a.remoteHarvest:null,returned25:a?.returned??null,
      up30:b?.upgrades??null,rcl30:b?.rcl??null,progress30:b?.progress??null,
      loss30:b?(b.downgradeLoss||0):null,downgradeLoss:stats.downgradeLoss||0,
      ...Object.fromEntries(counters.map(k=>[k,r.logistics[i][k]]))}
  })
  const complete=summary.every(s=>s.rcl5!==null)
  assert.equal(r.end,complete?Math.max(...summary.map(s=>s.rcl5)):limit,
    'Truncated or continued past the stop condition')
  return {summary,status:complete?'complete':'limit'}
}

function validate(r,seed,version){
  assert.equal(r.seed,seed);assert.equal(r.version,version)
  for(const k of ['mode','limit','processor','engine'])assert.equal(r[k],spec[k],k)
  assert(Number.isSafeInteger(r.end)&&r.end>0&&r.end<=limit)
  const expected=prepare(seed,spec.mode,version)
  for(const k of ['terrain','controllers','rooms','coords','exits'])
    assert.deepEqual(r[k],expected.world[k],seed+' '+k)
  assert.equal(r.players.length,2);assert.equal(r.logistics.length,2)
  const gates=[]
  for(const [i,p] of expected.players.entries()){
    const player=r.players[i],room=i?8:0
    assert.equal(player.room,room)
    assert.equal(player.name,i?'East':'West')
    assert.deepEqual(player.spawn,p.spawn)
    assert.equal(player.target,p.target)
    assert.deepEqual(player.options,p.options)
    for(const h of stations(p))gates.push({room,side:i,kind:'gate',...h.gate})
  }
  assert.deepEqual(r.sites,gates)
  const hashes=expected.modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,sha(v)])))
  assert.deepEqual(r.moduleHashes,hashes,'Stale or mismatched AI modules')
  const worldHash=sha(JSON.stringify([r.rooms,r.terrain,r.controllers,r.coords,r.exits,
    r.players.map(p=>[p.room,p.spawn,p.target])]))
  const controllerSteps=expected.players[0].steps[4]
  number(controllerSteps,'controllerSteps')
  assert.equal(controllerSteps,expected.players[1].steps[4],'Mirrored routes disagree')
  const isTest=Boolean(blind?.seeds.includes(seed))
  assert(isTest||seeds.includes(seed),'Undeclared map')
  assert.equal(r.samples.at(-1).tick,r.end)
  assert.deepEqual(r.samples.at(-1).logistics,r.logistics)
  return {label:labels[version],controllerSteps,blind:isTest,blindIndex:(isTest?blind.seeds:seeds).indexOf(seed)+1,
    limit,end:r.end,worldHash,moduleHash:moduleDigest(expected.modules),...summarize(r)}
}


const metrics=['rcl3','rcl4','rcl5','up25','home25','returned25','up30','rcl30','progress30','loss30','downgradeLoss',
  'dryTicks','stationTicks','priorityTrips','drops','roiNet','roiReturned','roiFleet','roiClaims',...counters]
function report(manifest,list){
  const csv=[['order','seed','version','side','status','end','under30000','controllerSteps',...metrics].join(',')]
  const wins={fast:0,both:0,sides:0,finished:0,short:[0,0],long:[0,0]}
  for(const [i,seed] of list.entries()){
    const group=manifest[seed],g=group.v14
    let fast=0
    for(const [side,s] of g.summary.entries()){
      const good=Number(Number.isSafeInteger(s.rcl5)&&s.rcl5>0&&s.rcl5<successBefore)
      fast+=good
      wins.sides++
      wins.finished+=Number(s.rcl5!==null)
      const sub=wins[g.controllerSteps>25?'long':'short']
      sub[0]+=good;sub[1]++
      csv.push([i+1,seed,blind?.variants[0]||'v14',sideNames[side],g.status,g.end,good,g.controllerSteps,...metrics.map(k=>s[k])].join(','))
    }
    wins.fast+=fast
    if(fast===2)wins.both++
  }
  return {csv:csv.join('\n')+'\n',wins}
}
function verify(dir,raw=false){
  assert(blind,'Need a frozen seed list')
  const load=f=>fs.readFileSync(path.join(dir,f))
  const manifest=JSON.parse(load('manifest.json'))
  assert.deepEqual(JSON.parse(load('blind-seeds.json')),blind)
  const all=[...seeds,...blind.seeds]
  assert.equal(Object.keys(manifest).length,14)
  for(const seed of all){
    const entry=manifest[seed].v14
    const {path:file,hash,sourceHash,size,...meta}=entry
    assert.equal(file,seed+'-v14-'+hash.slice(0,10)+'.bin')
    const buf=load(file)
    assert.equal(gitHash(buf),hash)
    assert.equal(buf.length,size)
    const replayData=JSON.parse(z.gunzipSync(buf))
    assert.deepEqual(meta,validate(replayData,seed,blind.variants[0]))
    if(raw){
      const src=fs.readFileSync(logfile(seed,blind.variants[0]))
      assert.equal(sha(src),sourceHash)
      assert.deepEqual(replay(JSON.parse(src)),replayData)
    }
    const control=manifest[seed].v13range
    if(entry.blind)assert(!control)
    else {
      assert.equal(control.worldHash,entry.worldHash)
      assert.equal(control.controllerSteps,entry.controllerSteps)
      assert.equal(control.path,'../v13/'+seed+'-v13range-'+control.hash.slice(0,10)+'.bin')
      assert.equal(gitHash(load(control.path)),control.hash)
      const p=JSON.parse(z.gunzipSync(load(control.path)))
      assert.equal(p.seed,seed)
      assert.deepEqual(p.players.map(x=>x.milestones.rcl5??null),control.summary.map(s=>s.rcl5))
    }
  }
  for(const [name,list] of [['training',seeds],['blind',blind.seeds]]){
    const {csv,wins}=report(manifest,list)
    assert.equal(load(name+'.csv').toString(),csv)
    console.log(name,wins)
  }
}
if(require.main===module)verify(path.resolve(process.argv[2]),process.argv.includes('--raw'))
module.exports={spec,blind,logfile,replay,summarize,validate,report,verify}
