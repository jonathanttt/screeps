'use strict'
// Export public objects and metrics only. No code, object IDs, logs or Memory.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {gzipSync}=require('node:zlib'),{createHash}=require('node:crypto')
const {read}=require('../engine/score.cjs'),{file}=require('./duel.cjs')
const {breakdown}=require('./breakdown.cjs')
const {measures}=require('../../v22/publish.cjs')
function stopped(p){
  // Only these two preserved traces are diagnostic. Never send a partial
  // recorder file to duel.summary, breakdown or a tournament ranking.
  assert.equal(p.variant,'PoolBunker')
  const raw=fs.readFileSync(path.join(__dirname,'scratch/guest/scratch',path.basename(file(p),'.json.gz')+'.frames'))
  const digest=createHash('sha256').update(raw).digest('hex')
  assert.equal(digest,['398686d5b53810a9f291a5b5200c1e68995db9827c550279727e7fbe6d807fdc',
    '4257813a1394f59df851469c18079a63cd4e4a5a7f34ede6af4873e5388c579e'][p.leg])
  const frames=JSON.parse('['+raw+']')
  const world=require('../four/map.cjs').arena(p.seed)
  assert.equal(require('../four/map.cjs').hash(world.terrain),p.terrain)
  const players=p.homes.map((h,i)=>({room:p.rooms.indexOf(h),version:i===p.leg?'Greed':'Overmind',spawn:p.spawns[i]}))
  assert.deepEqual(world.rooms,p.rooms)
  assert.deepEqual(world.controllers,p.controllers)
  assert.deepEqual(world.coords,p.coords)
  assert.equal(frames.at(-1).tick,[9850,11050][p.leg])
  frames.forEach((f,k)=>assert.equal(f.tick,k*50||1))
  const d={...world,players,frames}
  const lines=[p.leg,1-p.leg]
  const samples=frames.map(f=>({sides:lines.map(i=>({
    rcl:f.scores[i].rcl,alive:f.scores[i].alive,liquid:f.ledger[i].liquid,
    buildings:{extension:f.structures.filter(a=>a[0]===players[i].room&&a[3]==='extension').length}
  }))}))
  const windows=[]
  let prev
  const totals=(f,i)=>{
    const s=f.scores[i]
    return {remote:s.remoteHarvest,returned:s.returned,delivered:f.flow[i].delivered,
      net:require('../engine/score.cjs').income(f,i),build:f.cost[i].build,upgrades:s.upgrades}
  }
  for(const f of frames)if(f.tick%2000===0||f===frames.at(-1)){
    const current=lines.map(i=>totals(f,i))
    const sides=current.map((s,j)=>Object.fromEntries(Object.entries(s).map(([k,v])=>[k,v-(prev?.[j][k]||0)])))
    windows.push({through:f.tick,sides})
    prev=current
  }
  const partial={digest,samples,contact:{},windows,players:lines.map(i=>({player:players[i].version,home:p.homes[i]}))}
  return select(d,p,partial)
}
function select(d,p,partial){
  const b=partial||breakdown(d,p)
  assert(partial||b.valid)
  const {rooms,controllers,coords,terrain}=d
  const players=d.players.map(({version,room,spawn})=>({version,room,spawn}))
  const frames=d.frames.map(({tick,structures,holders,creeps,ledger},k)=>{
    const stats=b.players.map((_,j)=>{
      const i=j?1-p.leg:p.leg,side=b.samples[k].sides[j],l=ledger[i],s=d.frames[k].scores[i]
      const {score}=measures(d.frames,k,i),c=d.frames[k].cost[i]
      const row={score,rcl:side.rcl,alive:side.alive,liquid:side.liquid,extension:side.buildings.extension,
        upgrades:s.upgrades,local:s.harvest-s.remoteHarvest,remote:s.remoteHarvest,returned:s.returned,
        delivered:d.frames[k].flow[i].delivered,build:c.build,spawn:c.spawn,lost:l.lostCost,
        assets:l.creepValue+l.spawningValue+l.builtValue}
      assert(Object.values(row).every(Number.isFinite))
      if(tick===p.limit)assert.equal(score,b.players[j].score)
      return row
    })
    return {tick,structures,holders,creeps,stats}
  })
  const film={rooms,controllers,coords,terrain,players,frames}
  const bytes=gzipSync(JSON.stringify(film),{level:7})
  const retry=p.variant==='PoolBoundary'
  const name=(retry?'rematch':b.players[1].player.toLowerCase())+'-'+p.leg+'.bin'
  const {seed,leg,limit,engine,cpu}=p
  const {firstRoom,firstHit,roomTicks,nearTicks}=b.contact
  const refusals=retry?Object.values(d.duelCheck.refused).map(a=>{
    const j=d.rooms.indexOf(a.room)
    const kind=k=>d.frames[k].structures.find(([room,x,y,type,owner])=>
      room===j&&x===a.x&&y===a.y&&(type==='container'||(type==='constructionSite'&&owner===1-p.leg)))?.[3]||null
    return {...a,before:kind(Math.floor((a.first-1)/50)),after:kind(Math.ceil(a.first/50)),end:kind(d.frames.length-1)}
  }):[]
  const summary={name,refusals,retry,clean:!partial&&!refusals.length,valid:!partial,trace:partial?.digest,through:frames.at(-1).tick,sha:createHash('sha256').update(bytes).digest('hex'),seed,leg,limit,engine,cpu,
    players:b.players,spawn:p.spawns[0],firstRoom,firstHit,roomTicks,nearTicks,
    end:frames.at(-1).stats,windows:b.windows.map(({through,sides})=>({through,sides}))}
  return {bytes,summary}
}
function build(dir,rematch=false){
  const root=path.resolve(dir,'v22/open')
  assert(fs.existsSync(path.join(root,'../four/paint.js')))
  const games=[]
  for(const pair of [require('./overmind-pair.json'),require('./pair.json')]){
    assert.deepEqual(pair.map(x=>x.leg),[0,1])
    assert.deepEqual(pair[0],{...pair[1],leg:0,entrant:pair[0].entrant})
    for(const p of pair)games.push(p.variant==='PoolBunker'?stopped(p):select(read(file(p)),p))
  }
  if(rematch){
    const runner=require('./rematch.cjs')
    runner.report()
    games.unshift(...runner.plans.map(p=>select(read(file(p)),p)))
  }
  const data=games.map(x=>x.summary)
  assert.equal(new Set(data.map(q=>q.name)).size,rematch?6:4)
  fs.mkdirSync(root,{recursive:true})
  for(const {summary,bytes} of games)fs.writeFileSync(path.join(root,summary.name),bytes)
  const template=fs.readFileSync(path.join(__dirname,'observer.html'),'utf8')
  fs.writeFileSync(path.join(root,'index.html'),template.replace('/*DATA*/null',()=>JSON.stringify(data).replaceAll('<','\\u003c')))
  fs.writeFileSync(path.join(__dirname,'observer.json'),JSON.stringify(data)+'\n')
  return data
}
if(require.main===module)console.table(build(process.argv[2],process.argv.includes('--rematch')).map(q=>[q.name,q.through,...(q.valid?q.end.map(a=>a.score):['void'])]))
module.exports={select,build,stopped}
