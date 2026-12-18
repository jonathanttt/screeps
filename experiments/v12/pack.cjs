'use strict'
// Rebuild one seed or the whole set. Only finished races can enter the manifest.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const crypto=require('node:crypto'),assert=require('node:assert/strict')
const seeds=[41019,11989,59366]
const labels={v10:'V10 原版',ground:'V12 落地接力',container:'V12 容器接力'}
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const gitHash=b=>crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')
function atomic(file,bytes){
 const tmp=file+'.'+process.pid+'.tmp'
 fs.writeFileSync(tmp,bytes)
 fs.renameSync(tmp,file)
}
function pack(dir,seed,version,manifest){
 assert(Object.hasOwn(labels,version)&&Number.isSafeInteger(seed)&&seed>0)
 const base=version==='v10',file=path.join(__dirname,base?'../v10/runs/both':'runs/'+version,'results',seed+'-open.json')
 if(!fs.existsSync(file))return
 const raw=fs.readFileSync(file),r=JSON.parse(raw),sourceHash=sha(raw)
 const {terrain,controllers,rooms,coords,frames,players,end,logistics}=r
 assert.equal(r.seed,seed);assert.equal(r.mode,'open')
 assert.equal(r.engine,'4.3.4');assert.equal(r.processor,'4.4.3')
 assert.equal(players.length,2);assert.equal(logistics.length,2)
 assert.equal(end,frames.at(-1).tick)
 assert.equal(end,Math.max(...players.map(p=>p.milestones.rcl5)))
 const expected=base?require('../v10/plan.cjs').prepare(seed,'open','both'):
   require('./plan.cjs').prepare(seed,'open',version)
 for(const key of ['terrain','controllers','rooms','coords'])assert.deepEqual(r[key],expected.world[key],key)
 const sites=[]
 for(const [side,p] of expected.players.entries()){
   const room=side?8:0
   assert.equal(players[side].room,room)
   assert.deepEqual(players[side].spawn,p.spawn)
   assert.equal(players[side].target,p.target)
   assert.deepEqual(r.moduleHashes[side],Object.fromEntries(Object.entries(expected.modules[side]).map(([k,v])=>[k,sha(v)])))
   assert(Number.isInteger(players[side].milestones.rcl5)&&players[side].milestones.rcl5>0)
   if(!base)for(const {x,y,field} of p.sites)sites.push({room,side,kind:'hub',x,y,field})
 }
 const old=manifest[seed]?.[version]
 if(old?.sourceHash===sourceHash&&old.worldHash&&path.basename(old.path)===old.path&&fs.existsSync(path.join(dir,old.path))){
   const b=fs.readFileSync(path.join(dir,old.path))
   if(b.length===old.size&&gitHash(b)===old.hash)return
 }
 const worldHash=sha(JSON.stringify([terrain,controllers,rooms,coords,players.map(p=>[p.room,p.spawn,p.target])]))
 for(const [k,entry] of Object.entries(manifest[seed]||{}))
   if(k!==version&&entry.worldHash)assert.equal(entry.worldHash,worldHash,'Mismatched terrain or start '+seed+' '+k)
 const snap=frames.find(f=>f.tick===25000)
 const summary=players.map(({milestones:m},i)=>{
   const s=snap?.scores[i]
   return {...logistics[i],rcl5:m.rcl5,rcl4:m.rcl4,up25:s?.upgrades??null,
     home25:s?s.harvested-s.remoteHarvest:null,returned25:s?.returned??null,station25:s?.station??null}
 })
 for(const f of frames)for(const room of f.rooms){
   room.dots=room.dots.map(([n,x,y,e,i])=>[n.startsWith('rc')?1:n.startsWith('rm')?2:/^[uw]/.test(n)?3:n.startsWith('c')?4:n.startsWith('m')?5:0,x,y,e,i])
   // Preserve both piles and depots, including empty frames.
 }
 const b=z.gzipSync(JSON.stringify({seed,version,terrain,controllers,rooms,coords,frames,players,end,logistics,sites}),{level:5})
 const hash=gitHash(b),name=seed+'-'+version+'-'+hash.slice(0,10)+'.bin'
 atomic(path.join(dir,name),b)
 ;(manifest[seed]??={})[version]={label:labels[version],path:name,end,hash,size:b.length,sourceHash,worldHash,summary}
 console.log(name,end)
}
function build(dir,selected=seeds,versions=Object.keys(labels)){
 fs.mkdirSync(dir,{recursive:true})
 const file=path.join(dir,'manifest.json')
 const manifest=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{}
 for(const seed of selected)for(const key of versions)pack(dir,seed,key,manifest)
 atomic(file,JSON.stringify(manifest,null,2)+'\n')
 return manifest
}
if(require.main===module){
 const args=process.argv.slice(3),keys=args.filter(k=>Object.hasOwn(labels,k))
 const ids=args.filter(k=>!Object.hasOwn(labels,k)).map(Number)
 build(process.argv[2]||path.join(__dirname,'../../docs/v12'),ids.length?ids:seeds,keys.length?keys:undefined)
}
module.exports={build,pack,seeds,labels,gitHash,sha}
