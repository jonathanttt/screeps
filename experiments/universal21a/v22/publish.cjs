'use strict'
// node v22/publish.cjs <pages worktree> [--final]
// Only v22/ is written. Never use the earlier 20k replays as 70k controls.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const zlib = require('node:zlib')
const assert = require('node:assert/strict')
const {maps} = require('./protocol.json')
const ticks = 70000
const variants = ['V22', 'O', 'P']
const hash = buf => crypto.createHash('sha256').update(buf).digest('hex')
const round = n => Math.round(n * 1000) / 1000

// All rollups use the original 50 tick observations, including those between map frames.
function income(f,i) {
  if (!f) return 0
  const s = f.scores[i], c = f.cost[i]
  return s.harvest - s.remoteHarvest + f.flow[i].delivered - c.spawn - c.build - c.repair - c.tower - (c.boostEnergy ?? 0)
}
function measures(frames, k, i) {
  const f = frames[k], s = f.scores[i], l = f.ledger[i], a = f.account.sides[i]
  const old = k>100 ? frames[k-100] : null, far = frames[k-400]
  const rate = b => round((income(f,i) - income(b,i)) / (f.tick - (b?.tick || 0)))
  const regions = Object.entries(s.rooms).filter(([room,n]) => n > (old?.scores[i].rooms[room] || 0)).length
  const samples = frames.slice(Math.max(0,k-99),k+1)
  return {
    score:s.upgrades + l.liquid + (l.creepValue + l.spawningValue + l.builtValue) / 2,
    rate:rate(old), long:f.tick >= 20000 ? rate(f.tick === 20000 ? null : far) : null,
    busy:round(100 * samples.filter(b => b.ledger[i].spawningValue > 0).length / samples.length),
    regions, delivered:f.flow[i].delivered, rcl:s.rcl, upgrades:s.upgrades, spawn:f.cost[i].spawn,
    military:a.raidCost + a.escortCost, losses:l.attackDeaths, liquid:l.liquid, storage:l.storageEnergy
  }
}

function inspect(data, variant, ref, complete) {
  const {seed, rotation, frames, players, recorded:n} = data
  assert.equal(data.complete,complete)
  assert.equal(data.limit,ticks)
  assert.equal(data.engine,'4.4.3')
  assert.equal(data.variant,variant)
  assert.equal(seed,ref.seed)
  assert.equal(rotation,ref.rotation)
  assert.equal(hash(JSON.stringify(data.terrain)),ref.terrain)
  assert.deepEqual(players.map(p => [p.version,p.room,p.spawn]),ref.starts)
  const roles = ['V21.A','V10','V18.C'].map(v => players.findIndex(p => p.version===v))
  assert(roles.every(i => i>=0))
  const p = players[roles[0]]
  assert.deepEqual(players.map(p => p.hash),ref.programs[variant],'Program hash mismatch')
  if (variant === 'V22') assert(frames.some(f => f.v22?.axes), 'V22 decisions not recorded')
  assert.equal(n,frames.at(-1).tick)
  assert(complete ? n===ticks : n>0 && n<ticks)
  assert(frames.every((f,k) => f.tick===(k*50||1)))
  return {seed,rotation,variant,complete,roles,n,program:p.hash,terrain:ref.terrain}
}

function compact(data, meta) {
  const {players,frames,rooms,controllers,coords,terrain,seed} = data
  const checkpoints = {}
  const scene = {seed,rooms,controllers,coords,terrain,
    players:players.map(({version,room,spawn}) => ({version,room,spawn})),frames:[]}
  for (const [k,f] of frames.entries()) {
    if (f.tick !== 1 && f.tick%100 && f.tick!==meta.n) continue
    const obs = players.map((_,i) => measures(frames,k,i))
    for (const metrics of obs) {
      for (const [key,x] of Object.entries(metrics)) assert(Number.isFinite(x) || key==='long' && x===null,key)
    }
    const n = f.switchI.n || {}
    const sites = (n.sites||[]).filter(s => s.until > f.tick).map(s => ({name:s.name,until:s.until}))
    const quote = n.package?.plan?.room
    const flags = {active:n.active||[], sites, package:quote ? {plan:{room:quote}} : null}
    scene.frames.push({tick:f.tick,obs,v22:f.v22,creeps:f.creeps,holders:f.holders,structures:f.structures,switchI:{n:flags}})
    if (f.tick===meta.n || f.tick%5000===0 || f.tick===500 || f.tick===1000) {
      checkpoints[f.tick] = meta.roles.map(i => obs[i])
    }
  }
  // Retain each 100-tick score / decision sample even on very crowded boards.
  const bytes = zlib.gzipSync(JSON.stringify(scene),{level:7})
  const rcl5 = meta.roles.map(i => players[i].milestones.rcl5 ?? null)
  const file = meta.variant+'-'+seed+'.bin'
  return {bytes,row:{...meta,rcl5,checkpoints,file,sha:hash(bytes)}}
}

function load(variant,ref) {
  const id = [variant,ref.seed,ref.rotation,ticks].join('-')
  const final = path.join(__dirname,'results',id+'.json.gz')
  const partial = path.join(__dirname,'scratch',id+'.partial.json.gz')
  // The worker atomically promotes completed matches and unlinks their partial.
  for (const filename of [final,partial,final]) {
    let raw
    try { raw = fs.readFileSync(filename) }
    catch (e) { if (e.code==='ENOENT') continue; throw e }
    const data = JSON.parse(zlib.gunzipSync(raw))
    return compact(data,inspect(data,variant,ref,filename===final))
  }
}

function publish(site,final=false) {
  assert(site,'node v22/publish.cjs <pages worktree> [--final]')
  const dest = path.resolve(site,'v22')
  const manifest = {variants,ticks,seeds:maps.map(m=>m.seed),matches:[]}
  const files = []
  const csv = []
  for (const ref of maps) for (const variant of variants) {
    const match = load(variant,ref)
    if (!match) {
      assert(!final,'Missing '+variant+' '+ref.seed)
      continue
    }
    const {row,bytes} = match
    assert(!final || row.complete,'Incomplete '+variant+' '+ref.seed)
    files.push([row.file,bytes])
    manifest.matches.push(row)
    for (const [tick,entries] of Object.entries(row.checkpoints)) entries.forEach((metrics,j) => {
      const rcl5 = row.rcl5[j]
      csv.push({seed:ref.seed,variant,tick,final:row.complete&&+tick===ticks,player:[variant,'V10','Counter+'][j],
        ...metrics,rcl5:rcl5<=+tick ? rcl5 : null})
    })
  }
  const prev = path.join(dest,'manifest.json')
  if (fs.existsSync(prev)) {
    const last = JSON.parse(fs.readFileSync(prev,'utf8'))
    for (const old of last.matches) {
      const now = manifest.matches.find(m => m.file===old.file)
      assert(now && now.n>=old.n,'Refusing to replace a later replay with less data: '+old.file)
      assert.equal(now.program,old.program,'Strategy changed for '+old.file)
    }
  }
  fs.mkdirSync(dest,{recursive:true})
  for (const [file,buf] of files) fs.writeFileSync(path.join(dest,file),buf)
  const w = name => path.join(__dirname,'web',name)
  for (const name of ['index.html','app.js','style.css']) fs.copyFileSync(w(name),path.join(dest,name))
  // Share the exact V21.P map symbols, terrain and road colours. Only its chart differs.
  const paint = fs.readFileSync(path.join(__dirname,'../p/web/paint.js'),'utf8').split('function metric(')
  assert.equal(paint.length,2)
  fs.writeFileSync(path.join(dest,'paint.js'),paint[0].trimEnd()+'\n')
  fs.copyFileSync(path.join(__dirname,'../l/web/replay.js'),path.join(dest,'replay.js'))
  if (csv.length) fs.writeFileSync(path.join(dest,'results.csv'),[Object.keys(csv[0]).join(','),
    ...csv.map(r => Object.values(r).join(','))].join('\n')+'\n')
  fs.writeFileSync(prev,JSON.stringify(manifest)+'\n')
  return manifest
}

if (require.main===module) {
  const data = publish(process.argv[2],process.argv.includes('--final'))
  console.log('V22 replays',data.matches.length,'complete',data.matches.filter(r=>r.complete).length,'of 30')
}
module.exports = {publish,inspect,compact,measures,income}
