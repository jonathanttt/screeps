'use strict'
// One immutable gzip blob per race. The index never lists a partial write.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const {prepare,stations}=require('./plan.cjs'),v10=require('../v10/plan.cjs'),hub=require('../v10/hub')
const labels={v10:'V10 原版',v11:'V11 基地流場＋裝卸',v11relay:'V11 窄口接力',v11staff:'V11 錯峰補員',v11buffer:'V11 落地接力',v11partial:'V11 少量載貨逾時發車'}
const sha=(b,algo='sha256')=>crypto.createHash(algo).update(b).digest('hex')
function pack(dir,seed,version,manifest){
 const source=version==='v10'?'../v10/runs/both':'runs/'+version
 const file=path.join(__dirname,source,"results",seed+'-open.json')
 if(!fs.existsSync(file))return
 const raw=fs.readFileSync(file),r=JSON.parse(raw)
 assert.equal(r.engine,'4.3.4');assert.equal(r.processor,'4.4.3')
 assert.equal(r.mode,'open');assert.equal(r.seed,seed)
 assert.equal(r.end,r.frames.at(-1).tick)
 assert.equal(r.end,Math.max(...r.players.map(p=>p.milestones.rcl5)))
 const sourceHash=sha(raw)
 const old=manifest[seed]?.[version]
 if(old?.sourceHash===sourceHash&&fs.existsSync(path.join(dir,old.path)))return
 const expected=version==='v10'?v10.prepare(seed,'open','both'):prepare(seed,'open',version)
 assert.deepEqual(expected.world.terrain,r.terrain)
 const sites=[]
 for(const [side,p] of expected.players.entries()){
   const room=side?8:0,throats=stations(p)
   assert.deepEqual(r.moduleHashes[side],Object.fromEntries(Object.entries(expected.modules[side]).map(([k,v])=>[k,sha(v)])))
   assert.deepEqual(p.spawn,r.players[side].spawn)
   assert.equal(p.target,r.players[side].target)
   for(const h of throats)sites.push({room,side,kind:'gate',...h.gate})
   for(const field of [2,3]){
     const relay=['v11relay','v11buffer'].includes(version)&&throats.find(t=>t.field===field)
     const h=relay?relay.inner:hub.station(p.routes[field],p.terrain[0])
     if(h)sites.push({room,side,kind:'hub',...h})
   }
 }
 const {terrain,controllers,rooms,coords,frames,players,end,logistics}=r
 for(const f of frames)for(const room of f.rooms){
   room.dots=room.dots.map(([n,x,y,e,i])=>[n.startsWith('rc')?1:n.startsWith('rm')?2:/^[uw]/.test(n)?3:n.startsWith('c')?4:n.startsWith('m')?5:0,x,y,e,i])
   if(version!=='v11buffer')delete room.piles
 }
 const buf=z.gzipSync(JSON.stringify({terrain,controllers,rooms,coords,frames,players,end,logistics,sites}),{level:5})
 const hash=sha(Buffer.concat([Buffer.from('blob '+buf.length+'\0'),buf]),'sha1')
 const name=seed+'-'+version+'-'+hash.slice(0,10)+'.bin'
 fs.writeFileSync(path.join(dir,name),buf)
 const summary=players.map(({milestones:m,stats:s},i)=>{
   const snap=frames.find(f=>f.tick===25000).scores[i]
   const atGate=snap.gateVisits||0,idle=snap.gateIdle||0
   return {rcl5:m.rcl5,rcl4:m.rcl4,up25:snap.upgrades,home25:snap.harvested-snap.remoteHarvest,returned25:snap.returned,
     gate25:atGate?{visits:atGate,idle,idlePct:+(100*idle/atGate).toFixed(2)}:null,...logistics[i]}
 })
 ;(manifest[seed]??={})[version]={label:labels[version],path:name,end,hash,size:buf.length,sourceHash,summary}
 console.log(name,end)
}
function build(dir,seeds){
 fs.mkdirSync(dir,{recursive:true})
 const file=path.join(dir,'manifest.json')
 const manifest=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{} 
 for(const seed of seeds)for(const version in labels)pack(dir,seed,version,manifest)
 fs.writeFileSync(file,JSON.stringify(manifest,null,2)+'\n')
}
if(require.main===module)build(process.argv[2]||path.join(__dirname,'../../docs/v11'),process.argv.length>3?process.argv.slice(3).map(Number):[41019,59366,11989])
module.exports={build}
