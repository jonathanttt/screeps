'use strict'
// node league/publish.cjs ../../../pages-frontier
// Only pairs from the scheduled draw and a locked roster are eligible.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const zlib=require('node:zlib'),crypto=require('node:crypto')
const score=require('./engine/score.cjs')
const {rank}=require('./judge.cjs')
const {key,verifyPair}=require('./engine/match.cjs')
const {rounds,directory,logdir}=require('./arena.cjs')
const {measures}=require('../v22/publish.cjs')
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')

function schedule(){
  const pairs=[]
  for(const lock of fs.readdirSync(__dirname).sort()){
    const m=/^(train|round1|round2)-([A-Za-z0-9_-]+)\.lock\.json$/.exec(lock)
    if(!m)continue
    const group=m[1],round=rounds[group],rows=JSON.parse(fs.readFileSync(path.join(__dirname,lock),'utf8'))
    assert(rows.length>0 && rows.length%2===0)
    const candidates=new Set()
    for(let j=0;j<rows.length;j+=2){
      const first=rows[j],{seed,rotation,ticks,a,b,normalized}=first
      assert.equal(ticks,round.ticks)
      assert(round.maps.some(r=>r.seed===seed&&r.rotation===rotation),'unscheduled seed')
      assert.equal(b,rows[0].b)
      candidates.add(a)
      const legs=rows.slice(j,j+2)
      for(const [leg,r] of legs.entries()){
        const id=[key(a,b,leg),seed,rotation,ticks].join('-')
        assert.deepEqual(r,{id,seed,rotation,leg,a,b,ticks,normalized})
      }
      const id=[group,a,b,seed].join('-')
      assert(!pairs.some(p=>p.id===id),'duplicate '+id)
      pairs.push({id,group,seed,rotation,ticks,a,b,normalized,legs})
    }
    assert.equal(rows.length,round.maps.length*candidates.size*2)
    assert.equal(lock,[group,...candidates,rows[0].b].join('-')+'.lock.json')
  }
  const order=Object.keys(rounds)
  return pairs.sort((a,b)=>order.indexOf(a.group)-order.indexOf(b.group))
}

function validate(r,d,final){
  assert.equal(d.engine,'4.4.3')
  assert.equal(d.complete,final)
  assert.equal(d.seed,r.seed)
  assert.equal(d.rotation,r.rotation)
  assert.equal(d.variant,key(r.a,r.b,r.leg))
  assert.equal(d.league.leg,r.leg)
  assert.deepEqual(d.league.normalized,r.normalized)
  assert.deepEqual(d.roles,d.league.roles)
  assert.deepEqual(d.roles.slice().sort(),[0,1,2])
  assert.deepEqual(d.roles.map(i=>d.players[i].version),[r.a,r.b,'Counter+'])
  assert.equal(d.limit,r.ticks)
  assert.equal(d.recorded,d.frames.at(-1).tick)
  assert(d.frames.every((f,j)=>f.tick===(j*50||1)))
  if(final)score.stats(d)
  else assert(d.recorded>0&&d.recorded<d.limit)
  return d
}
function load(r){
  const result=path.join(directory,r.id+'.json.gz')
  const partial=path.join(logdir,r.id+'.partial.json.gz')
  for(const file of [result,partial,result]){
    let data
    try{data=score.read(file)}catch(e){if(e.code==='ENOENT')continue;throw e}
    return validate(r,data,file===result)
  }
  return null
}

function scene(d){
  if(!d)return null
  const {rooms,terrain,coords,controllers,roles,players}=d
  const frames=d.frames.map((f,k)=>{
    const obs=roles.map(i=>{
      const row=measures(d.frames,k,i),s=f.switchI.league[i]
      const {score,regions,rcl,upgrades,delivered,spawn,military,losses,liquid,storage}=row
      return {score,regions,rcl,upgrades,delivered,spawn,military,losses,liquid,storage,
        dual:s.fight?.dual??null,withdraw:s.fight?.withdraw??null,
        heal:s.parts?s.parts.heal||0:null,phase:s.phase,mode:s.mode,task:s.military}
    })
    return {tick:f.tick,obs,holders:f.holders,creeps:f.creeps,structures:f.structures,
      switchI:{n:{active:f.switchI.league[roles[0]].active||[]}}}
  })
  return {rooms,terrain,coords,controllers,roles,players:players.map(({version,spawn,room})=>({version,spawn,room})),frames}
}
function pair(row,games){
  const {legs,...entry}=row
  const [a,b]=games
  entry.progress=games.map(d=>({tick:d?.recorded||0,done:d?.complete===true}))
  if(a&&b)verifyPair(a,b)
  if(a?.complete&&b?.complete){
    const r=score.compare(a,b)
    entry.result={rows:r.rows,tailTicks:r.tailTicks,gap:r.scoreGap,tailGap:r.tailGap,
      aheadCounter:r.aheadCounter,legs:r.legs.map(([x,y])=>x.score-y.score)}
  }
  if(!a&&!b)return {entry}
  const bytes=zlib.gzipSync(JSON.stringify(games.map(scene)),{level:8})
  entry.file=row.id+'.bin'
  entry.sha=hash(bytes)
  return {entry,bytes}
}

function standings(pairs){
  const groups=new Map()
  for(const p of pairs){
    const key=[p.group,p.a,p.b].join('-')
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(p)
  }
  return [...groups.values()].map(group=>{
    const {group:stage,a,b}=group[0]
    const played=group.filter(p=>p.result).map(p=>({...p.result,scoreGap:p.result.gap}))
    const data=played.length ? rank(played) : null
    const complete=group.length===played.length
    return {stage,a,b,complete,planned:group.length,played:played.length,data,
      qualified:stage!=='train'&&complete?data.ahead:null}
  })
}

function publish(site){
  assert(site,'Provide the Pages worktree')
  const dest=path.resolve(site,'v22','league')
  const batch=schedule().map(p=>pair(p,p.legs.map(load)))
  const pairs=batch.map(p=>p.entry)
  const manifest={standings:standings(pairs),groups:Object.entries(rounds).map(([key,r])=>({key,ticks:r.ticks,maps:r.maps.length})),pairs}
  const existing=path.join(dest,'manifest.json')
  if(fs.existsSync(existing)){
    for(const prev of JSON.parse(fs.readFileSync(existing)).pairs){
      const current=pairs.find(r=>r.id===prev.id)
      assert(current&&prev.progress.every((x,i)=>current.progress[i].tick>=x.tick),'Missing previously published data for '+prev.id)
      assert.deepEqual(current.normalized,prev.normalized)
    }
  }
  fs.mkdirSync(dest,{recursive:true})
  for(const {entry,bytes} of batch)if(bytes)fs.writeFileSync(path.join(dest,entry.file),bytes)
  for(const file of ['index.html','app.js'])fs.copyFileSync(path.join(__dirname,'site',file),path.join(dest,file))
  const base=fs.readFileSync(path.join(__dirname,'../v22/web/style.css'),'utf8')
  fs.writeFileSync(path.join(dest,'style.css'),base+'\n'+fs.readFileSync(path.join(__dirname,'site/style.css'),'utf8'))
  const paint=fs.readFileSync(path.join(__dirname,'../p/web/paint.js'),'utf8').split('function metric(')
  assert.equal(paint.length,2)
  const board=paint[0].replace('function drawMap(){', 'function drawMap(el){').replace("const el=$('world'),c=", 'const c=')
  assert(!board.includes("$('world')"))
  fs.writeFileSync(path.join(dest,'paint.js'),board.trimEnd()+'\n')
  fs.writeFileSync(existing,JSON.stringify(manifest,null,2)+'\n')
  return manifest
}
if(require.main===module){
  const data=publish(process.argv[2])
  console.log('Scored pairs',data.pairs.filter(p=>p.result).length,'of',data.pairs.length,
    'available replays',data.pairs.filter(p=>p.file).length)
}
module.exports={schedule,validate,scene,pair,publish,standings}
