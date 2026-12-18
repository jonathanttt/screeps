'use strict'
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const assert=require('node:assert/strict')
const {gitHash,sha,moduleDigest}=require('../v13/pack.cjs')
const {config}=require('./outage.cjs'),plan=require('./plan.cjs')
const {summarize,table,inventory,stock,start,stop,end}=require('./score.cjs')
const cumulative=[0,0,200,45200,180200,585200,1800200,5445200]
const file=(s,v)=>path.join(__dirname,'runs',v+'-'+s,'results',s+'-open.json')
const num=n=>assert(Number.isSafeInteger(n)&&n>=0,'non-negative count: '+n)
function compact(r){
  for(const f of r.frames)for(const room of f.rooms)for(const d of room.dots){
    const n=d[0]
    assert.equal(typeof n,'string')
    d[0]=n.startsWith('rc')?1:n.startsWith('rm')?2:/^[uw]/.test(n)?3:n.startsWith('c')?4:n.startsWith('m')?5:n.startsWith('q')?6:0
  }
  return r
}
function validate(r,seed,variant){
  assert.equal(r.variant,variant);assert.equal(r.seed,seed)
  assert.equal(r.mode,'open')
  assert.equal(r.limit,end);assert.equal(r.end,end)
  assert.equal(r.engine,'4.3.4');assert.equal(r.processor,'4.4.3')
  assert.deepEqual(r.outage,config(false))
  const g=plan.prepare(seed,'open',variant)
  for(const k of ['terrain','coords','rooms','exits','controllers'])assert.deepEqual(r[k],g.world[k],k)
  const homes=g.players.map((p,i)=>[i?8:0,p.spawn,p.target,p.options])
  assert.deepEqual(r.players.map(p=>[p.room,p.spawn,p.target,p.options]),homes)
  const worldHash=sha(JSON.stringify([r.rooms,r.terrain,r.controllers,r.coords,r.exits,homes]))
  assert.deepEqual(r.moduleHashes,g.modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,sha(v)]))))
  const expectedSources=Array.from(new Set(g.players.map(p=>p.target))).flatMap(j=>r.coords[j].map(([x,y])=>[j,x,y].join(','))).sort()
  assert.deepEqual(r.cuts.map(c=>[c.tick,c.closed]),[[start+1,true],[stop+1,false]])
  for(const c of r.cuts)assert.deepEqual(c.sources.map(a=>a.slice(0,3).join(',')).sort(),expectedSources)
  const by=new Map()
  let last
  assert.equal(r.frames[0].tick,1);assert.equal(r.frames.at(-1).tick,end)
  for(const f of r.frames){
    const t=f.tick
    assert(t>(last?.tick||0)&&t<=end);by.set(t,f)
    assert.equal(f.rooms.length,9);assert.equal(f.scores.length,2)
    const closed=t>start&&t<=stop
    const energy=[0,0],alive=[0,0],outside=[0,0],cars=[0,0]
    for(const [j,room] of f.rooms.entries()){
      if(closed&&g.players.some(p=>p.target===j))assert(room.sources.every(n=>n===0))
      for(const [k,x,y,n,i] of room.dots){
        assert(i===0||i===1);num(k);num(x);num(y);num(n);assert(k<=6&&x<50&&y<50)
        energy[i]+=n;alive[i]++
        if(j!==r.players[i].room){outside[i]++;if(k===1)cars[i]++}
      }
    }
    for(const [i,s] of f.scores.entries()){
      const prev=last?.scores[i]
      assert.equal(s.tick,t)
      for(const k of ['warehouse','stored','bank','carried','site','work','away','awayCars','progress'])num(s[k])
      for(const k of ['upgrades','harvested','spent','returned','remoteHarvest','build','repair','reserveTicks']){
        num(s[k]);assert(s[k]>=(prev?.[k]||0),k+' T'+t)
      }
      const loss=s.downgradeLoss||0
      if(prev?.rcl>s.rcl){
        assert.equal(prev.rcl,s.rcl+1)
        const cost=cumulative[prev.rcl]-cumulative[s.rcl]
        assert.equal(loss-(prev.downgradeLoss||0),cost-Math.round(cost*.9))
      }else assert.equal(loss,prev?.downgradeLoss||0)
      assert.equal(s.upgrades,cumulative[s.rcl]+s.progress+loss)
      assert.equal(s.mine0+s.mine1,s.remoteHarvest)
      assert(s.remoteHarvest<=s.harvested)
      if(closed)assert.equal(s.remoteHarvest,prev.remoteHarvest)
      assert.equal(s.alive,alive[i]);assert.equal(s.away,outside[i]);assert.equal(s.awayCars,cars[i])
      assert.equal(s.carried,energy[i])
      const structures=f.rooms[r.players[i].room].structures
      const total=k=>structures.filter(o=>o[2]===k&&o[3]===i).reduce((sum,o)=>sum+o[4],0)
      assert.equal(total('storage'),s.warehouse)
      assert.equal(total('extension'),s.stored)
      assert.equal(stock(s),s.bank+total('extension')+total('storage')+energy[i])
    }
    last=f
  }
  for(let t=50;t<=end;t+=50)assert(by.has(t),'Missing snapshot '+t)
  for(const t of [start+1,stop+1])assert(by.has(t))
  assert.deepEqual(r.samples.map(s=>s.tick),r.frames.filter(f=>f.tick%500===0||[50,start+1,stop+1].includes(f.tick)).map(f=>f.tick))
  if(variant==='v15')for(const s of r.samples)for(const l of s.logistics)assert.equal(!!l.alert15,s.tick>start&&s.tick<=stop)
  for(const [i,p] of r.players.entries()){
    assert.deepEqual(p.stats,last.scores[i])
    for(const level of [2,3,4,5])assert.equal(p.milestones['rcl'+level],r.frames.find(f=>f.scores[i].rcl>=level)?.tick)
    for(const [k,test] of [
      ['restartMine',f=>f.tick>stop&&f.scores[i].remoteHarvest>by.get(stop).scores[i].remoteHarvest],
      ['restartReturn',f=>f.tick>stop&&f.scores[i].returned>by.get(stop).scores[i].returned],
      ['storage',f=>f.rooms[p.room].structures.some(o=>o[2]==='storage')],
      ['savings',f=>f.scores[i].warehouse>0],
      ['allHome',f=>f.tick>start&&f.tick<=stop&&f.scores[i].away===0],
      ['carsHome',f=>f.tick>start&&f.tick<=stop&&f.scores[i].awayCars===0]
    ])assert.equal(p.milestones[k],r.frames.find(test)?.tick,k)
  }
  return {worldHash,moduleHash:moduleDigest(g.modules),controllerSteps:g.players[0].steps[4]}
}
function build(dir,verify=false,raw=false){
  const dest=f=>path.join(dir,f)
  if(!verify)fs.mkdirSync(dir,{recursive:true})
  const saved=verify?JSON.parse(fs.readFileSync(dest('manifest.json'))):null
  const result={},ledger=[]
  for(const seed of plan.seeds){
    const group=result[seed]={}
    let ref
    for(const v of plan.variants){
      let r,bin,sourceHash
      if(verify){
        const entry=saved[seed][v]
        bin=fs.readFileSync(dest(entry.path))
        assert.equal(gitHash(bin),entry.hash)
        r=JSON.parse(z.gunzipSync(bin))
        sourceHash=entry.sourceHash
        if(raw){
          const data=fs.readFileSync(file(seed,v))
          assert.equal(sha(data),sourceHash)
          assert.deepEqual(r,compact(JSON.parse(data)))
        }
      }else{
        const data=fs.readFileSync(file(seed,v))
        sourceHash=sha(data);r=compact(JSON.parse(data))
        bin=z.gzipSync(JSON.stringify(r),{level:8})
      }
      const meta=validate(r,seed,v)
      if(!ref)ref=r
      else assert.equal(meta.worldHash,group.v14b.worldHash)
      const hash=gitHash(bin),name=seed+'-'+v+'-'+hash.slice(0,10)+'.bin'
      if(!verify&&!fs.existsSync(dest(name)))fs.writeFileSync(dest(name),bin,{flag:'wx'})
      assert.equal(gitHash(fs.readFileSync(dest(name))),hash)
      group[v]={...meta,end:r.end,path:name,hash,sourceHash,size:bin.length,summary:[0,1].map(i=>summarize(r,ref,i))}
      ledger.push(...inventory(r))
    }
  }
  const outputs={
    'results.csv':table(result),
    'energy.csv':[Object.keys(ledger[0]).join(','),...ledger.map(o=>Object.values(o).join(','))].join('\n')+'\n',
    'manifest.json':JSON.stringify(result,null,2)+'\n'
  }
  for(const [f,s] of Object.entries(outputs)){
    if(verify)assert.equal(fs.readFileSync(dest(f),'utf8').replaceAll('\r\n','\n'),s)
    else fs.writeFileSync(dest(f),s)
  }
  if(verify)assert.deepEqual(saved,result)
  console.log(verify?'Verified':'Built',ledger.length,'samples',plan.seeds)
}
if(require.main===module)build(path.resolve(process.argv[2]),process.argv.includes('--verify'),process.argv.includes('--raw'))
module.exports={validate,compact,build,file}
