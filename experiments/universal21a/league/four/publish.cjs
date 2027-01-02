'use strict'
// From experiments/universal21a: node league/four/publish.cjs ../../../pages-frontier
// Read-only. No simulation imports or execution. Never discover matches by globbing results.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib')
const assert=require('node:assert/strict'),crypto=require('node:crypto')
const {measures}=require('../../v22/publish.cjs')
const hash=data=>crypto.createHash('sha256').update(data).digest('hex')
const digest=x=>hash(JSON.stringify(x))
const seats=[0,1,2,3]
const mean=values=>values.reduce((a,b)=>a+b,0)/values.length
const income=(f,i)=>f.scores[i].harvest-f.scores[i].remoteHarvest+f.flow[i].delivered-
  f.cost[i].spawn-f.cost[i].build-f.cost[i].repair-f.cost[i].tower

function schedule(dir=__dirname){
  const result=[]
  const draw=JSON.parse(fs.readFileSync(path.join(dir,'draw.json'),'utf8'))
  for(const file of fs.readdirSync(dir).sort()){
    const m=/^(pilot|challenge|defend)\.lock\.json$/.exec(file)
    if(!m)continue
    const group=m[1],rows=JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'))
    const bySeed=new Map()
    for(const row of rows){
      assert(Number.isSafeInteger(row.seed))
      assert(draw[group].includes(row.seed))
      assert(Number.isSafeInteger(row.ticks)&&row.ticks>=100&&row.ticks%50===0)
      assert.equal(row.versions.length,4)
      assert.equal(new Set(row.versions).size,4)
      assert(row.versions.every(s=>/^[\w.+-]{1,32}$/.test(s)))
      assert.deepEqual([...row.roles].sort(),seats)
      assert.equal(row.id,['Four'+group,row.seed,row.rotation,row.ticks].join('-'))
      if(!bySeed.has(row.seed))bySeed.set(row.seed,[])
      bySeed.get(row.seed).push(row)
    }
    assert.deepEqual([...bySeed.keys()],draw[group])
    for(const [seed,rows] of bySeed){
      rows.sort((a,b)=>a.rotation-b.rotation)
      assert.deepEqual(rows.map(r=>r.rotation),seats)
      const {versions,terrain,ticks,normalized}=rows[0]
      for(const r of rows){
        assert.deepEqual(r.versions,versions)
        assert.deepEqual(r.normalized,normalized)
        assert.equal(r.terrain,terrain)
        assert.equal(r.ticks,ticks)
      }
      for(const i of seats)assert.deepEqual(rows.map(r=>r.roles[i]).sort(),seats)
      assert(!result.some(x=>x.seed===seed),'Duplicate seed '+seed)
      result.push({seed,group,versions,terrain,ticks,normalized,rows})
    }
  }
  const order=['pilot','challenge','defend']
  return result.sort((a,b)=>order.indexOf(a.group)-order.indexOf(b.group))
}
function validate(r,d,complete){
  assert.equal(d.engine,'4.4.3')
  assert.equal(d.complete,complete)
  assert.equal([d.variant,d.seed,d.rotation,d.limit].join('-'),r.id)
  assert.equal(d.seed,r.seed)
  assert.equal(d.limit,r.ticks)
  assert.equal(d.rotation,r.rotation)
  assert.equal(d.players.length,4)
  assert.deepEqual(d.league.roles,r.roles)
  assert.deepEqual(d.league.versions,r.versions)
  assert.deepEqual(d.league.normalized,r.normalized)
  assert.deepEqual(r.roles.map(i=>d.players[i].version),r.versions)
  assert.equal(d.rooms.length,16)
  assert.equal(d.terrain.length,16)
  assert.equal(digest(d.terrain),r.terrain)
  assert.equal(d.recorded,d.frames.at(-1).tick)
  if(complete)assert.equal(d.recorded,d.limit)
  else assert(d.recorded>0&&d.recorded<d.limit)
  assert(d.frames.every((f,k)=>f.tick===(k*50||1)&&f.switchI.league.length===4))
  return d
}
function load(row,dir=__dirname){
  const final=path.join(dir,'results',row.id+'.json.gz')
  const partial=path.join(dir,'scratch',row.id+'.partial.json.gz')
  for(const file of [final,partial,final]){
    let bytes
    try{bytes=fs.readFileSync(file)}catch(e){if(e.code==='ENOENT')continue;throw e}
    return validate(row,JSON.parse(zlib.gunzipSync(bytes)),file===final)
  }
  return null
}
function scene(d){
  if(!d)return null
  const {rooms,terrain,coords,controllers,players,league:{roles}}=d
  const frames=d.frames.map((f,k)=>{
    const obs=roles.map(i=>{
      const x=f.switchI.league[i],b=x.fight
      const {score,rcl,upgrades,delivered,spawn,military,losses,liquid,storage}=measures(d.frames,k,i)
      const start=k>100?d.frames[k-100]:null
      const rate=(income(f,i)-(start?income(start,i):0))/(f.tick-(start?.tick||0))
      assert([score,rate,rcl,upgrades,delivered,spawn,military,losses,liquid].every(Number.isFinite))
      return {score,rcl,upgrades,delivered,spawn,military,losses,liquid,storage,rate,
        self:b?.self??null,support:b?.support??null,dual:b?.dual??null,withdraw:b?.withdraw??null,
        capital:x.capital,atlas:x.atlas,picket:x.picket,wing:x.wing,dividend:x.dividend,relief:x.relief,lifeline:x.lifeline,landing:x.landing,succession:x.succession,harbor:x.harbor,pace:x.pace,anchor:x.anchor,reach:x.reach,pursuit:x.pursuit,phase:x.phase,mode:x.mode,task:x.military,active:x.active||[]}
    })
    const {tick,creeps,holders,structures}=f
    return {tick,creeps,holders,structures,obs}
  })
  return {rooms,terrain,coords,controllers,roles,players:players.map(({version,room,spawn})=>({version,room,spawn})),frames}
}
function rank(legs,versions){
  assert.equal(legs.length,4)
  assert(legs.every(leg=>leg.length===4))
  const rows=seats.map(i=>{
    const values=legs.map(leg=>leg[i])
    const wins=legs.filter(leg=>leg.every((other,j)=>i===j||leg[i].score>other.score)).length
    const row={version:versions[i],wins}
    for(const key of ['score','rate','upgrades','delivered','military','losses','self','support','dual','withdraw']){
      const ns=values.map(o=>o[key])
      row[key]=ns.every(Number.isFinite)?mean(ns):null
    }
    assert(Number.isFinite(row.score))
    return row
  }).sort((a,b)=>b.score-a.score)
  return {rows,winner:rows[0].score>rows[1].score?rows[0].version:null}
}
function pack(scheduled,games){
  const {rows,...entry}=scheduled
  const progress=entry.progress=games.map((game,k)=>({
    roles:rows[k].roles,tick:game?.recorded||0,done:game?.complete===true
  }))
  const first=games.find(Boolean)
  if(!first)return {entry}
  const layout=d=>[d.rooms,d.controllers,d.coords,d.players.map(p=>[p.room,p.spawn])]
  for(const game of games)if(game)assert.deepEqual(layout(game),layout(first))
  const runs=games.map(scene)
  if(progress.every(s=>s.done)){
    entry.result=rank(runs.map(run=>run.frames.at(-1).obs),entry.versions)
    // Transpose the score sheet back to map coordinates. Never compare
    // different starting rooms when attributing a deficit to a strategy.
    entry.result.starts=seats.map(seat=>{
      const room=first.rooms[first.players[seat].room]
      const samples=entry.versions.map((version,i)=>{
        const rotation=rows.findIndex(r=>r.roles[i]===seat)
        const run=runs[rotation],obs=run.frames.at(-1).obs[i]
        const harvested=games[rotation].frames.at(-1).scores[seat].remoteHarvest
        return {version,rotation,harvested,delivered:obs.delivered,score:obs.score}
      })
      return {room,samples,score:mean(samples.map(x=>x.score)),delivered:mean(samples.map(x=>x.delivered))}
    })
  }
  const bytes=zlib.gzipSync(JSON.stringify(runs),{level:7})
  entry.file=entry.group+'-'+entry.seed+'.bin'
  entry.sha=hash(bytes)
  return {entry,bytes}
}
function series(maps){
  const batches=new Map()
  for(const map of maps){
    const key=digest([map.group,map.ticks,map.versions,map.normalized])
    if(!batches.has(key))batches.set(key,[])
    batches.get(key).push(map)
  }
  return [...batches.values()].map(batch=>{
    const {versions,group,ticks}=batch[0]
    const done=batch.filter(map=>map.result)
    const rows=done.length?versions.map(version=>{
      const obs=done.map(map=>map.result.rows.find(r=>r.version===version))
      const first=done.filter(map=>map.result.winner===version).length
      const worst=Math.min(...done.map((m,i)=>obs[i].score-Math.max(...m.result.rows.filter(r=>r.version!==version).map(r=>r.score))))
      return {version,first,worst,score:mean(obs.map(r=>r.score)),rate:mean(obs.map(r=>r.rate))}
    }).sort((a,b)=>b.score-a.score||b.first-a.first||b.worst-a.worst||a.version.localeCompare(b.version)):[]
    const clear=done.length===batch.length&&rows[0].score>rows[1].score&&rows[0].first*2>done.length
    return {group,ticks,versions,seeds:batch.map(m=>m.seed),count:done.length,rows,leader:clear?rows[0].version:null}
  })
}
function publish(worktree){
  assert(worktree,'Supply a Pages worktree')
  const dest=path.resolve(worktree,'v22','four')
  const batch=schedule().map(r=>pack(r,r.rows.map(x=>load(x))))
  const evolution=path.join(__dirname,'../evolve')
  for(let gen=0;gen<3;gen++){
    const lock=path.join(evolution,'generation'+gen+'.json')
    if(!fs.existsSync(lock))continue
    const {jobs:rows,candidates}=JSON.parse(fs.readFileSync(lock))
    const {seed,versions,terrain,ticks,normalized}=rows[0]
    assert.equal(rows.length,4)
    for(const i of seats)assert.deepEqual(rows.map(r=>r.roles[i]).sort(),seats)
    const group='genes'+(gen+1)
    const data=pack({group,seed,versions,terrain,ticks,normalized,rows,candidates},rows.map(r=>load(r,evolution)))
    const scoreFile=path.join(evolution,'scores'+gen+'.json')
    if(data.entry.result&&fs.existsSync(scoreFile))data.entry.fitness=JSON.parse(fs.readFileSync(scoreFile)).table
    batch.push(data)
  }
  const trial=path.join(evolution,'trial.json')
  if(fs.existsSync(trial)){
    const rows=JSON.parse(fs.readFileSync(trial))
    const {seed,versions,terrain,ticks,normalized}=rows[0]
    const original=batch.find(b=>b.entry.group==='genes1').entry
    assert.equal(seed,original.seed)
    for(const i of seats){
      assert.deepEqual(rows.map(r=>r.roles[i]).sort(),seats)
      assert.deepEqual(rows[i].normalized,normalized)
      assert.deepEqual(rows[i].roles,original.progress[i].roles)
      assert.equal(rows[i].terrain,original.terrain)
      assert.equal(rows[i].ticks,original.ticks)
    }
    for(const i of [1,3])assert.equal(normalized[i],original.normalized[i])
    batch.push(pack({group:'wedge',seed,versions,terrain,ticks,normalized,rows},rows.map(r=>load(r,evolution))))
  }
  const playoff=path.join(evolution,'final.json')
  if(fs.existsSync(playoff)){
    const {jobs,candidate}=JSON.parse(fs.readFileSync(playoff))
    const draw=JSON.parse(fs.readFileSync(path.join(evolution,'holdout-draw.json')))
    assert.equal(jobs.length,8)
    for(const seed of draw.seeds){
      const rows=jobs.filter(r=>r.seed===seed)
      assert.deepEqual(rows.map(r=>r.rotation),seats)
      const {versions,terrain,ticks,normalized}=rows[0]
      assert.deepEqual(versions,[candidate.name,...draw.rivals])
      for(const i of seats){
        assert.deepEqual(rows.map(r=>r.roles[i]).sort(),seats)
        assert.deepEqual(rows[i].normalized,jobs[0].normalized)
        assert.deepEqual(rows[i].versions,versions)
        assert.equal(rows[i].terrain,terrain)
        assert.equal(rows[i].ticks,draw.ticks)
      }
      const games=rows.map(r=>load(r,evolution))
      const data=pack({group:'playoff',seed,versions,terrain,ticks,normalized,rows,candidates:[candidate]},games)
      if(data.entry.result){
        const {game}=require('../evolve/arena.cjs')
        data.entry.fitness=require('../evolve/genes.cjs').select(games.map((d,i)=>game(d,rows[i])))
      }
      batch.push(data)
    }
  }
  const diagnostic=path.join(__dirname,'../diagnostic')
  for(const [group,name] of [['cup','cup.json'],['expansion','expansion-lock.json'],['invest','reinvest-lock.json'],['growth','growth-lock.json'],['joint','joint-lock.json'],['captain','captain-lock.json'],['lease','lease-lock.json'],['crown','crown-lock.json'],['atlas','atlas-lock.json'],['picket','picket-lock.json'],['wing','wing-lock.json'],['masters','masters-lock.json'],['dividend','dividend-lock.json'],['relief','relief-lock.json'],['lifeline','lifeline-lock.json'],['landing','landing-lock.json'],['succession','succession-lock.json'],['harbor','harbor-lock.json'],['pace','pace-lock.json'],['anchor','anchor-lock.json']]){
    const lock=path.join(diagnostic,name)
    if(!fs.existsSync(lock))continue
    const jobs=JSON.parse(fs.readFileSync(lock))
    assert.equal(jobs.length,8)
    for(const seed of new Set(jobs.map(j=>j.seed))){
      const existing=batch.filter(b=>b.entry.seed===seed)
      if(group==='relief'||group==='harbor'){
        assert.equal(existing.length,1)
        assert.equal(existing[0].entry.group,group==='harbor'?'succession':'dividend')
        assert.equal(existing[0].entry.terrain,jobs.find(j=>j.seed===seed).terrain)
      }else assert(!existing.length)
      const rows=jobs.filter(j=>j.seed===seed)
      assert.deepEqual(rows.map(j=>j.rotation),seats)
      const {versions,terrain,ticks,normalized}=rows[0]
      for(const i of seats){
        assert.deepEqual(rows.map(r=>r.roles[i]).sort(),seats)
        assert.deepEqual(rows[i].normalized,jobs[0].normalized)
        assert.deepEqual(rows[i].versions,jobs[0].versions)
        assert.equal(rows[i].terrain,terrain)
        assert.equal(rows[i].ticks,20000)
      }
      const games=rows.map(j=>load(j,diagnostic))
      const data=pack({group,seed,versions,terrain,ticks,normalized,rows},games)
      if(group!=='cup')data.entry.hits=games.map(g=>g?.complete?g.roles.map(i=>
        g.recovery[i].episodes.filter(e=>e.tick>5000&&e.tick<=g.limit-300)
          .map(e=>[e.tick,e.room,e.target,e.delay])):null)
      batch.push(data)
    }
  }
  // Opening trials reuse the original terrain and player seats. Keep the
  // full matches addressable by their old numeric hashes.
  for(const variant of ['Launch','Stride','Reach','Press','Relay','Cut','Advance','Repeat','Long','Greed','Clear']){
    const study=['Launch','Stride','Reach'].includes(variant)?'reach':'pursuit'
    const lock=path.join(diagnostic,study+'-'+variant+'-lock.json')
    if(!fs.existsSync(lock))continue
    const jobs=JSON.parse(fs.readFileSync(lock))
    const group=variant.toLowerCase()
    const full=['Long','Greed','Clear'].includes(variant)
    if(full){
      assert.equal(jobs.length,8)
      // Never select only completed or favorable seats from a long round.
      if(!jobs.every(j=>fs.existsSync(path.join(diagnostic,'scratch',study,'results',j.id+'.json.gz'))))continue
    }
    for(const seed of new Set(jobs.map(j=>j.seed))){
      const rows=jobs.filter(r=>r.seed===seed).sort((a,b)=>a.rotation-b.rotation)
      const {versions,terrain,ticks,normalized}=rows[0]
      const parent=batch.find(x=>x.entry.group==='anchor'&&x.entry.seed===seed)
      assert.equal(parent.entry.terrain,terrain)
      assert.deepEqual(rows.map(r=>r.rotation),seats)
      assert.equal(ticks,full?20000:4000)
      for(const j of rows){
        assert.deepEqual(j.normalized,normalized)
        assert.deepEqual(j.versions,versions)
        assert.deepEqual(j.roles,parent.entry.progress[j.rotation].roles)
        assert.deepEqual(j.normalized.slice(0,3),parent.entry.normalized.slice(0,3))
      }
      const games=rows.map(j=>load(j,path.join(diagnostic,'scratch',study)))
      assert(games.every(g=>g?.complete))
      for(const g of games){
        const seat=g.league.roles[3]
        if(study==='pursuit'){
          assert.deepEqual(g.players.map(p=>p.hash),rows[g.rotation].hashes)
          const orders=g.pursuit.orders
          assert.equal(orders.reduce((n,o)=>n+o.cost,0),g.frames.at(-1).cost[seat].spawn)
          for(const f of g.frames){
            const p=f.switchI.league[seat].pursuit
            const spent=orders.filter(o=>o.press&&o.tick<=f.tick).reduce((n,o)=>n+o.cost,0)
            f.switchI.league[seat].pursuit={...p,requested:p.spent,spent}
            if(full){
              const growth={launch:0,drill:0,fleet:0,claim:0,paid:0}
              for(const o of orders){
                if(o.tick>f.tick)break
                if(!o.growth)continue
                assert(['launch','drill','fleet','claim'].includes(o.growth))
                growth[o.growth]++
                growth.paid+=o.cost
              }
              f.switchI.league[seat].pursuit.expansion={...growth,reserve:f.scores[seat].reserve,
                delivered:f.flow[seat].delivered,net:require('../engine/score.cjs').income(f,seat)}
            }
          }
          continue
        }
        const orders=g.reachOrders.filter(x=>x.seat===seat&&(x.early||x.fast||x.shift))
        for(const f of g.frames){
          const fired=orders.filter(x=>x.tick<=f.tick)
          const last=fired.at(-1),flow=f.flow[seat]
          f.switchI.league[seat].reach={
            early:fired.filter(r=>r.early).length,fast:fired.filter(r=>r.fast).length,
            shift:fired.filter(r=>r.shift).length,harvest:flow.harvested,credit:flow.delivered,
            inbound:flow.inbound,decay:flow.decay,taken:flow.taken,
            last:last?[last.tick,last.type,last.room]:null}
        }
      }
      batch.push(pack({group,seed,versions,terrain,ticks,normalized,rows},games))
    }
  }
  const maps=batch.map(x=>x.entry)
  // Before the first frame, offer a terrain preview only. Match the lock
  // exactly without building opponents, running a tick or generating a score.
  for(const map of maps)if(!map.file){
    const {rooms,homes,terrain,controllers,coords,spawns}=require('./map.cjs').arena(map.seed)
    assert.equal(digest(terrain),map.terrain)
    map.preview={rooms,homes,terrain,controllers,coords,spawns}
  }
  const manifest=path.join(dest,'manifest.json')
  if(fs.existsSync(manifest)){
    for(const old of JSON.parse(fs.readFileSync(manifest)).maps){
      const current=maps.find(m=>m.seed===old.seed&&m.group===old.group)
      assert(current&&old.progress.every((p,i)=>current.progress[i].tick>=p.tick),'Cannot roll back '+old.seed)
      for(const k of ['terrain','versions','normalized','ticks','group'])assert.deepEqual(current[k],old[k])
    }
  }
  fs.mkdirSync(dest,{recursive:true})
  for(const {bytes,entry} of batch)if(bytes)fs.writeFileSync(path.join(dest,entry.file),bytes)
  for(const name of ['app.js','index.html'])fs.copyFileSync(path.join(__dirname,'site',name),path.join(dest,name))
  const base=fs.readFileSync(path.join(__dirname,'../../v22/web/style.css'),'utf8')
  fs.writeFileSync(path.join(dest,'style.css'),base+'\n'+fs.readFileSync(path.join(__dirname,'site/style.css'),'utf8'))
  const paint=fs.readFileSync(path.join(__dirname,'../../p/web/paint.js'),'utf8').split('function metric(')
  assert.equal(paint.length,2)
  const board=paint[0].replaceAll('w/3','w/4').replaceAll('i%3','i%4').replaceAll('i/3','i/4')
    .replace('function drawMap(){',"function drawMap(el=$('world')){").replace("const el=$('world'),c=","const c=")
    .replace("     if(role==='rv'){",`     if(role==='injured'){
       const q=all?1:.58
       c.save();c.beginPath();c.moveTo(x-q,y-q);c.lineTo(x+q,y+q);c.moveTo(x+q,y-q);c.lineTo(x-q,y+q)
       c.strokeStyle='#ffb688';c.lineWidth=all?.42:.24;c.stroke();c.restore()
     }
     if(role==='rv'){`)
  assert(board.includes("role==='injured'"))
  assert(board.includes('i%4*w/4')&&board.includes('Math.floor(i/4)*w/4')&&board.includes("drawMap(el="))
  fs.writeFileSync(path.join(dest,'paint.js'),board.trimEnd()+'\n')
  fs.writeFileSync(manifest,JSON.stringify({maps,series:series(maps)},null,2)+'\n')
  return maps
}
module.exports={schedule,validate,load,scene,pack,rank,series,publish}
if(require.main===module){
  const maps=publish(process.argv[2])
  console.log('Completed',maps.filter(m=>m.result).length,'of',maps.length,'maps. Replays',maps.filter(m=>m.file).length)
}
