'use strict'
// node pack.cjs <v16-site-dir> [--verify [--raw]] [--partial]
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const {sha,gitHash,moduleDigest}=require('../v13/pack.cjs')
const {compact}=require('../v15/pack.cjs')
const {limit,summarize,report}=require('./web/metrics.cjs')
const plan=require('./plan.cjs')
const total=[0,0,200,45200,180200,585200,1800200,5445200]
const file=(s,v)=>path.join(__dirname,'runs',v+'-'+s,'results',s+'-open.json')
const num=n=>assert(Number.isSafeInteger(n)&&n>=0,'Non-negative count: '+n)
const validKey=k=>/^[A-Za-z0-9_-]+$/.test(k)&&plan.variants.includes(k)
const name=(s,v,h)=>s+'-'+v+'-'+h.slice(0,10)+'.bin'

function world(r,seed,version){
  const g=plan.prepare(seed,'open',version)
  assert.equal(r.seed,seed);assert.equal(r.variant,version)
  assert.equal(r.mode,'open');assert.equal(r.engine,'4.3.4');assert.equal(r.processor,'4.4.3')
  for(const k of ['rooms','terrain','controllers','coords','exits'])assert.deepEqual(r[k],g.world[k],k)
  const homes=g.players.map((p,i)=>[i?8:0,p.spawn,p.target,p.options])
  assert.deepEqual(r.players.map(p=>[p.room,p.spawn,p.target,p.options]),homes)
  const hashes=g.modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,sha(v)])))
  assert.deepEqual(r.moduleHashes,hashes,'Strategy differs from recorded modules')
  const worldHash=sha(JSON.stringify([r.rooms,r.terrain,r.controllers,r.coords,r.exits,homes]))
  return {worldHash,moduleHash:moduleDigest(g.modules),controllerSteps:g.players[0].steps[4]}
}
function validate(r,seed,version){
  const meta=world(r,seed,version)
  assert.equal(r.limit,limit,'Only blind finals may be published')
  assert.equal(r.end,Math.max(...r.players.map(p=>p.milestones.rcl5??limit)))
  assert(r.end<=limit);num(r.end)
  assert.equal(r.frames[0].tick,1)
  assert.equal(r.frames.at(-1).tick,r.end)
  const seen=new Set()
  let prev
  for(const f of r.frames){
    const t=f.tick
    num(t);assert(t>(prev?.tick||0));seen.add(t)
    assert.equal(f.rooms.length,9);assert.equal(f.scores.length,2)
    const energy=[0,0],alive=[0,0],outside=[0,0],cars=[0,0]
    for(const [j,room] of f.rooms.entries()){
      assert.equal(room.sources.length,r.coords[j].length)
      for(const [type,x,y,n,i] of room.dots){
        assert(i===0||i===1);num(type);num(x);num(y);num(n);assert(type<=6&&x<50&&y<50)
        alive[i]++;energy[i]+=n
        if(r.players[i].room!==j){outside[i]++;if(type===1)cars[i]++}
      }
      for(const [x,y,n] of room.piles){num(x);num(y);num(n);assert(x<50&&y<50)}
    }
    for(const [i,s] of f.scores.entries()){
      const last=prev?.scores[i]
      assert.equal(s.tick,t)
      for(const k of ['stored','carried','bank','work','away','awayCars','progress'])num(s[k])
      for(const k of ['upgrades','harvested','spent','returned','remoteHarvest','build','repair','reserveTicks']){
        num(s[k]);assert(s[k]>=(last?.[k]||0),k+' T'+t)
      }
      const loss=s.downgradeLoss||0
      if(last?.rcl>s.rcl){
        assert.equal(last.rcl,s.rcl+1)
        const cost=total[last.rcl]-total[s.rcl]
        assert.equal(loss-(last.downgradeLoss||0),cost-Math.round(cost*.9))
      }else assert.equal(loss,last?.downgradeLoss||0)
      assert.equal(s.upgrades,total[s.rcl]+s.progress+loss)
      assert.equal(s.mine0+s.mine1,s.remoteHarvest)
      assert(s.remoteHarvest<=s.harvested)
      assert.equal(s.alive,alive[i]);assert.equal(s.carried,energy[i])
      assert.equal(s.away,outside[i]);assert.equal(s.awayCars,cars[i])
      const structures=f.rooms[r.players[i].room].structures
      const stock=k=>structures.filter(o=>o[2]===k&&o[3]===i).reduce((a,o)=>a+o[4],0)
      assert.equal(stock('extension'),s.stored);assert.equal(stock('storage'),s.warehouse)
    }
    prev=f
  }
  for(let t=50;t<=r.end;t+=50)assert(seen.has(t),'Missing snapshot '+t)
  assert.deepEqual(r.samples.map(s=>s.tick),r.frames.filter(f=>f.tick===50||!(f.tick%500)||f.tick===r.end).map(f=>f.tick))
  for(const [i,p] of r.players.entries()){
    assert.deepEqual(p.stats,prev.scores[i])
    for(const lvl of [2,3,4,5])assert.equal(p.milestones['rcl'+lvl],r.frames.find(f=>f.scores[i].rcl>=lvl)?.tick)
  }
  return meta
}

// One public file per race. The raw hash includes the unabridged creep names.
function packOne(dir,seed,v,entry=null,raw=false){
  let r,bin,sourceHash
  assert(validKey(v));num(seed)
  if(entry){
    assert.match(entry.hash,/^[a-f0-9]{40}$/);assert.equal(entry.path,name(seed,v,entry.hash))
    bin=fs.readFileSync(path.join(dir,entry.path))
    assert.equal(gitHash(bin),entry.hash)
    r=JSON.parse(z.gunzipSync(bin));sourceHash=entry.sourceHash
    assert.match(sourceHash,/^[a-f0-9]{64}$/)
    if(raw){
      const src=fs.readFileSync(file(seed,v))
      assert.equal(sha(src),sourceHash)
      assert.deepEqual(r,compact(JSON.parse(src)))
    }
  }else{
    const src=fs.readFileSync(file(seed,v))
    sourceHash=sha(src);r=compact(JSON.parse(src))
  }
  const meta=validate(r,seed,v)
  if(!entry)bin=z.gzipSync(JSON.stringify(r),{level:8})
  const hash=gitHash(bin),filename=name(seed,v,hash)
  if(!entry){
    const dest=path.join(dir,filename)
    if(!fs.existsSync(dest))fs.writeFileSync(dest,bin,{flag:'wx'})
    assert.equal(gitHash(fs.readFileSync(dest)),hash)
  }
  return {...meta,sourceHash,end:r.end,path:filename,hash,size:bin.length,summary:[0,1].map(i=>summarize(r,i))}
}
function build(dir,verify=false,raw=false,partial=false){
  const {seeds,variants,stable,sourceHash,drawnAt}=require('./draw.cjs').check()
  const shortlist=JSON.parse(fs.readFileSync(path.join(__dirname,'policy/shortlist.json')))
  require('./policy/rank.cjs').check(shortlist)
  const dest=f=>path.join(dir,f)
  if(!verify)fs.mkdirSync(dir,{recursive:true})
  const saved=verify?JSON.parse(fs.readFileSync(dest('manifest.json'))):null
  const data={},ready=[]
  for(const s of seeds){
    if(partial&&!(saved?saved[s]:variants.every(v=>fs.existsSync(file(s,v)))))continue
    const g=data[s]={}
    ready.push(s)
    for(const v of variants){
      if(verify)assert(saved[s]?.[v],'Missing replay '+s+' / '+v)
      g[v]=packOne(dir,s,v,saved?.[s]?.[v],raw)
    }
    assert.equal(g[variants[0]].worldHash,g[variants[1]].worldHash)
  }
  assert(ready.length,'No completed pair')
  const study={seeds:ready,variants,limit,planned:seeds.length,stable,shortlist,sourceHash,drawnAt,
    configs:Object.fromEntries(variants.map(v=>[v,plan.configs[v]??null]))}
  const text={'study.json':JSON.stringify(study,null,2)+'\n','results.csv':report(data,ready,variants)}
  if(verify)assert.deepEqual(saved,data)
  else text['manifest.json']=JSON.stringify(data,null,2)+'\n'
  for(const [f,s] of Object.entries(text)){
    if(verify)assert.equal(fs.readFileSync(dest(f),'utf8').replaceAll('\r\n','\n'),s)
    else fs.writeFileSync(dest(f),s)
  }
  console.log(verify?'Verified':'Built',ready.length,'paired maps',variants.join(' / '))
  return data
}
if(require.main===module){
  const [dir,...flags]=process.argv.slice(2)
  assert(dir&&!dir.startsWith('--')&&flags.every(k=>['--verify','--raw','--partial'].includes(k)))
  assert(!flags.includes('--raw')||flags.includes('--verify'))
  build(path.resolve(dir),flags.includes('--verify'),flags.includes('--raw'),flags.includes('--partial'))
}
module.exports={build,packOne,validate,world,compact,file}
