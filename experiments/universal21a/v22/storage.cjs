'use strict'
// The last local storage checkpoint can precede T70000. Keep its own clock.
// Publish only the construction counters, never a server database or Memory.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const zlib = require('node:zlib')
const {hash} = require('./match.cjs')
const {maps,ticks} = require('./protocol.json')
const scratch = path.join(__dirname, 'scratch')
const rows=[]
for (const dir of fs.readdirSync(scratch)) {
  const file=path.join(scratch,dir,'db.json')
  if (!fs.existsSync(file)) continue
  const raw=fs.readFileSync(file,'utf8')
  if (!raw.includes('v22Director')) continue
  const {collections}=JSON.parse(raw)
  const db=k=>collections.find(c=>c.name===k).data
  const time=Number(db('env')[0].data.gameTime)
  if (time < ticks - 1000 || time > ticks+1) continue
  const bot=db('users.code').find(c=>c.modules.v22Director)
  const terrain=hash(db('rooms.terrain').map(r=>r.terrain))
  const ref=maps.find(m=>m.terrain===terrain)
  if(!bot||!ref)continue
  const i=ref.starts.findIndex(a=>a[0]==='V21.A')
  assert.equal(hash(bot.modules),ref.programs.V22[i])
  const own=db('rooms.objects').filter(o=>o.user===bot.user)
  const storage=own.find(o=>o.type==='storage')
  const site=own.find(o=>o.type==='constructionSite' && o.structureType==='storage')
  const replay=path.join(__dirname,'results',['V22',ref.seed,ref.rotation,ticks].join('-')+'.json.gz')
  if(!fs.existsSync(replay))continue
  const d=JSON.parse(zlib.gunzipSync(fs.readFileSync(replay)))
  assert.equal(d.complete,true)
  assert.equal(d.players[i].hash,hash(bot.modules))
  assert(!rows.some(x=>x.seed===ref.seed),'multiple snapshots for seed')
  rows.push({seed:ref.seed,rcl5:d.players[i].milestones.rcl5??null,
    firstApprovedSample:d.frames.find(f=>f.v22.vault)?.tick??null,
    snapshotGameTime:time, siteProgress:site?.progress??null, siteTotal:site?.progressTotal??null,
    alreadyBuilt:!!storage, firstBuiltSample:d.frames.find(f=>f.ledger[i].storageValue)?.tick??null,
    maxEnergySample:Math.max(...d.frames.map(f=>f.ledger[i].storageEnergy)),
    finalEnergy:d.frames.at(-1).ledger[i].storageEnergy})
}
rows.sort((a,b)=>a.seed-b.seed)
console.table(rows)
if(process.argv.includes('--final')){
  assert.equal(rows.length,maps.length)
  fs.writeFileSync(path.join(__dirname,'storage.json'),JSON.stringify(rows,null,2)+'\n')
}
