'use strict'
// Energy inventory snapshots at a fixed cadence, using the public replay files.
const fs=require('node:fs'),z=require('node:zlib'),path=require('node:path')
const assert=require('node:assert/strict')
const {gitHash}=require('../v13/pack.cjs')
function sample(r,f,i){
  const home=r.players[i].room,s=f.scores[i]
  const near=([x,y])=>r.coords[home].some(([a,b])=>Math.max(Math.abs(a-x),Math.abs(b-y))<=1)
  const piles=f.rooms[home].piles
  const sum=a=>a.reduce((n,p)=>n+p[2],0)
  const carried=f.rooms.flatMap(m=>m.dots).reduce((n,d)=>n+(d[4]===i?d[3]:0),0)
  assert.equal(carried,s.carried)
  assert.equal(f.rooms[home].structures.reduce((n,o)=>n+(o[2]==='extension'?o[4]:0),0),s.stored)
  const stock=s.bank+s.stored
  return {tick:f.tick,rcl:s.rcl,harvested:s.harvested,remoteHarvest:s.remoteHarvest,
    returned:s.returned,upgrades:s.upgrades,spawnCost:s.spent,build:s.build,repair:s.repair,
    spawnAndExtensions:stock,carried,ownedEnergy:stock+carried,
    homeSourcePiles:sum(piles.filter(near)),homeOtherPiles:sum(piles.filter(p=>!near(p)))}
}
function compile(dir){
  const load=f=>fs.readFileSync(path.join(dir,f))
  const rows=[]
  for(const [name,key,group] of [['manifest','v14','blind'],['lines','candidate','followup']]){
    const manifest=JSON.parse(load(name+'.json'))
    for(const [seed,entries] of Object.entries(manifest)){
      const meta=entries[key],data=load(meta.path)
      assert.equal(meta.hash,gitHash(data))
      const r=JSON.parse(z.gunzipSync(data))
      assert.equal(String(r.seed),seed)
      const set=group==='blind'&&!meta.blind?'training':group
      for(const f of r.frames.filter(f=>f.tick%5000===0||f.tick===r.end)){
        for(const i of [0,1])rows.push({set,seed,version:r.version,side:i?'SE':'NW',...sample(r,f,i)})
      }
    }
  }
  return [Object.keys(rows[0]).join(','),...rows.map(r=>Object.values(r).join(','))].join('\n')+'\n'
}
if(require.main===module){
  const dir=path.resolve(process.argv[2]),file=path.join(dir,'energy.csv')
  const csv=compile(dir)
  if(process.argv.includes('--verify'))assert.equal(fs.readFileSync(file,'utf8'),csv)
  else fs.writeFileSync(file,csv)
  console.log(csv.trim().split('\n').length-1,'energy snapshots')
}
module.exports={sample,compile}
