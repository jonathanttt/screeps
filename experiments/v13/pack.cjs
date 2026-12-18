'use strict'
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const crypto=require('node:crypto'),assert=require('node:assert/strict')
const {prepare}=require('./plan.cjs')
const {stations}=require('../v11/plan.cjs')
const seeds=[41019,11989,59366]
const labels={
  v13:'V13 原版',
  v13steady:'V13 指定交貨（700）',
  v13range:'V13 依路程換代'
}
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const moduleDigest=modules=>sha(JSON.stringify(modules.map(m=>
  Object.keys(m).sort().map(k=>[k,sha(m[k])]))))
const gitHash=b=>crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')

function build(dir=path.join(__dirname,'../../docs/v13'),selection=seeds){
 fs.mkdirSync(dir,{recursive:true})
 const v11Manifest=JSON.parse(fs.readFileSync(path.join(dir,'../v11/manifest.json'),'utf8'))
 const file=path.join(dir,'manifest.json')
 const manifest=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{}
 for(const seed of selection){
   assert(seeds.includes(seed),'No V10/V11 controls for seed '+seed)
   const rawPath=v=>path.join(__dirname,'runs',v,'results',seed+'-open.json')
   const available=Object.keys(labels).filter(v=>fs.existsSync(rawPath(v)))
   // A clean checkout contains only packaged races. Do not add a selector
   // with just the older controls or overwrite a published V13 reference.
   if(!available.length&&!manifest[seed])continue
   const baseGroup=v11Manifest[seed]||{}
   assert(baseGroup.v10&&baseGroup.v11,'Missing comparison data for '+seed)
   assert(manifest[seed]?.v13||available.includes('v13'),'Missing V13 baseline for '+seed)
   manifest[seed]??={}
   for(const refKey of ['v10','v11']){
     if(baseGroup[refKey]){
       manifest[seed][refKey]={...baseGroup[refKey],path:'../v11/'+path.basename(baseGroup[refKey].path)}
     }
   }
   for(const version of available){
     const resFile=rawPath(version)
     const raw=fs.readFileSync(resFile),r=JSON.parse(raw),sourceHash=sha(raw)
     assert.equal(r.engine,'4.3.4');assert.equal(r.processor,'4.4.3')
     assert.equal(r.mode,'open');assert.equal(r.seed,seed);assert.equal(r.variant,version)
     assert.equal(r.end,r.frames.at(-1).tick)
     assert(r.players.every(p=>Number.isSafeInteger(p.milestones.rcl5)&&p.milestones.rcl5>0),'Incomplete race')
     assert.equal(r.end,Math.max(...r.players.map(p=>p.milestones.rcl5)))
     const expected=prepare(seed,'open',version)
     for(const k of ['terrain','coords','controllers','rooms'])assert.deepEqual(r[k],expected.world[k])
     assert.equal(r.players.length,2);assert.equal(r.logistics.length,2)
     const sites=[]
     for(const [side,p] of expected.players.entries()){
       const room=side?8:0
       assert.deepEqual(r.moduleHashes[side],Object.fromEntries(Object.entries(expected.modules[side]).map(([k,v])=>[k,sha(v)])))
       assert.deepEqual(p.spawn,r.players[side].spawn)
       assert.equal(p.target,r.players[side].target)
       assert.equal(r.players[side].room,room)
       assert(!r.logistics[side].station)
       for(const s of p.sites||[])sites.push({room,side,kind:'hub',...s})
       for(const h of stations(p))sites.push({room,side,kind:'gate',...h.gate})
     }
     const {terrain,controllers,rooms,coords,frames,players,end,logistics}=r
     for(const f of frames)for(const room of f.rooms){
       room.dots=room.dots.map(([n,x,y,e,i])=>[n.startsWith('rc')?1:n.startsWith('rm')?2:/^[uw]/.test(n)?3:n.startsWith('c')?4:n.startsWith('m')?5:0,x,y,e,i])
     }
     const snap25=frames.find(f=>f.tick===25000)
     assert(snap25,'Missing T25000 snapshot for '+seed+'/'+version)
     const summary=players.map(({milestones:m},i)=>{
       const s=snap25.scores[i]
       return {rcl5:m.rcl5,rcl4:m.rcl4,up25:s.upgrades,home25:s.harvested-s.remoteHarvest,returned25:s.returned,...logistics[i]}
     })
     const buf=z.gzipSync(JSON.stringify({seed,version,terrain,controllers,rooms,coords,frames,players,end,logistics,sites}),{level:5})
     const hash=gitHash(buf),name=seed+'-'+version+'-'+hash.slice(0,10)+'.bin'
     fs.writeFileSync(path.join(dir,name),buf)
     manifest[seed][version]={label:labels[version],path:name,end,hash,size:buf.length,sourceHash,moduleHash:moduleDigest(expected.modules),summary}
     console.log(name,end)
   }
   const group=manifest[seed]
   group.v13.label=labels.v13
   if(group.v13steady){
     const same=require('node:util').isDeepStrictEqual(
       prepare(seed,'open','v13steady').modules,
       prepare(seed,'open','v13range').modules)
     if(same&&!group.v13range)group.v13steady.alsoRange=true
     else delete group.v13steady.alsoRange
   }
 }
 assert(Object.keys(manifest).length,'No packaged or completed V13 runs found')
 fs.writeFileSync(file,JSON.stringify(manifest,null,2)+'\n')
 return manifest
}
if(require.main===module)build(process.argv[2]||path.join(__dirname,'../../docs/v13'),process.argv.length>3?process.argv.slice(3).map(Number):seeds)
module.exports={build,gitHash,sha,seeds,labels,moduleDigest}
