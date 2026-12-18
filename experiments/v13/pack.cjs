'use strict'
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const crypto=require('node:crypto'),assert=require('node:assert/strict')
const {prepare}=require('./plan.cjs')
const {stations}=require('../v11/plan.cjs')
const labels={v13:'V13 高階編制＋雙倍遠礦'}
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const gitHash=b=>crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')

function build(dir=path.join(__dirname,'../../docs/v13'),seeds=[41019]){
 fs.mkdirSync(dir,{recursive:true})
 const v11Manifest=JSON.parse(fs.readFileSync(path.join(dir,'../v11/manifest.json'),'utf8'))
 const file=path.join(dir,'manifest.json')
 const manifest=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{}
 for(const seed of seeds){
   const baseGroup=v11Manifest[seed]||{}
   manifest[seed]??={}
   for(const refKey of ['v10','v11']){
     if(baseGroup[refKey]){
       manifest[seed][refKey]={...baseGroup[refKey],path:'../v11/'+path.basename(baseGroup[refKey].path)}
     }
   }
   for(const version of Object.keys(labels)){
     const resFile=path.join(__dirname,'runs',version,'results',seed+'-open.json')
     if(!fs.existsSync(resFile))continue
     const raw=fs.readFileSync(resFile),r=JSON.parse(raw),sourceHash=sha(raw)
     assert.equal(r.engine,'4.3.4');assert.equal(r.processor,'4.4.3')
     assert.equal(r.mode,'open');assert.equal(r.seed,seed)
     assert.equal(r.end,r.frames.at(-1).tick)
     assert.equal(r.end,Math.max(...r.players.map(p=>p.milestones.rcl5)))
     const expected=prepare(seed,'open',version)
     assert.deepEqual(expected.world.terrain,r.terrain)
     const sites=[]
     for(const [side,p] of expected.players.entries()){
       const room=side?8:0
       assert.deepEqual(r.moduleHashes[side],Object.fromEntries(Object.entries(expected.modules[side]).map(([k,v])=>[k,sha(v)])))
       assert.deepEqual(p.spawn,r.players[side].spawn)
       assert.equal(p.target,r.players[side].target)
       for(const h of stations(p))sites.push({room,side,kind:'gate',...h.gate})
     }
     const {terrain,controllers,rooms,coords,frames,players,end,logistics}=r
     for(const f of frames)for(const room of f.rooms){
       room.dots=room.dots.map(([n,x,y,e,i])=>[n.startsWith('rc')?1:n.startsWith('rm')?2:/^[uw]/.test(n)?3:n.startsWith('c')?4:n.startsWith('m')?5:0,x,y,e,i])
     }
     const snap25=frames.find(f=>f.tick===25000)||frames.at(-1)
     const summary=players.map(({milestones:m},i)=>{
       const s=snap25.scores[i]
       return {rcl5:m.rcl5,rcl4:m.rcl4,up25:s.upgrades,home25:s.harvested-s.remoteHarvest,returned25:s.returned,...logistics[i]}
     })
     const buf=z.gzipSync(JSON.stringify({seed,version,terrain,controllers,rooms,coords,frames,players,end,logistics,sites}),{level:5})
     const hash=gitHash(buf),name=seed+'-'+version+'-'+hash.slice(0,10)+'.bin'
     fs.writeFileSync(path.join(dir,name),buf)
     manifest[seed][version]={label:labels[version],path:name,end,hash,size:buf.length,sourceHash,summary}
     console.log(name,end)
   }
 }
 fs.writeFileSync(file,JSON.stringify(manifest,null,2)+'\n')
 return manifest
}
if(require.main===module)build(process.argv[2]||path.join(__dirname,'../../docs/v13'),process.argv.length>3?process.argv.slice(3).map(Number):[41019])
module.exports={build,gitHash,sha}
