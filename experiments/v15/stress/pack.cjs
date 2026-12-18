'use strict'
// node stress/pack.cjs <site/v15> [--verify] [--raw]
// Reuse the main viewer format but never include the pressure test in its
// world list. Only the 40,000-tick results from stress-run.cjs are accepted.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const {sha,moduleDigest,gitHash}=require('../../v13/pack.cjs')
const {compact}=require('../pack.cjs')
const plan=require('./plan.cjs')
const end=40000,start=10000
const cumulative=[0,0,200,45200,180200,585200,1800200,5445200]
const file=(s,v)=>path.join(__dirname,'../runs','stress-'+v,'results',s+'-open.json')
const num=(n,key)=>assert(Number.isSafeInteger(n)&&n>=0,'Invalid '+key+' '+n)
const near=([x,y],[a,b],d)=>Math.max(Math.abs(x-a),Math.abs(y-b))<=d
const rate=(n,d)=>d?Number((n/d).toFixed(2)):null

function summarize(r,i){
  const p=r.players[i],m=p.milestones
  let prev,n=0,gap=0,longestGap=0,emptyWorkerSamples=0,cars=0,peakCars=0,piles=0
  for(const f of r.frames){
    if(f.tick<start||f.tick%50)continue
    const s=f.scores[i]
    if(f.tick>start){
      assert(prev&&prev.tick===f.tick-50)
      gap=s.upgrades===prev.upgrades?gap+50:0
      longestGap=Math.max(longestGap,gap)
      if(!s.work)emptyWorkerSamples++
      const home=f.rooms[p.room]
      const local=home.dots.filter(d=>d[4]===i&&(d[0]===1||d[0]===4)&&near(d.slice(1),p.spawn,2)).length
      cars+=local
      peakCars=Math.max(peakCars,local)
      for(const a of home.piles)if(r.coords[p.room].some(x=>near(a,x,1)))piles+=a[2]
      n++
    }
    prev=s
  }
  assert.equal(n,(end-start)/50)
  const {starvation:q,fleet14}=r.samples.at(-1).logistics[i]
  const capped=[0,1].reduce((sum,k)=>sum+(fleet14[k]?.cap15?.ticks??0),0)
  return {rcl4:m.rcl4??null,rcl5:m.rcl5??null,longestGap,
    up40:prev.upgrades,spent40:prev.spent,emptyWorkerSamples,
    spawnCars:rate(cars,n),peakCars,avgPile:rate(piles,n),
    dry:rate(q.dryTicks*100,q.stationTicks),perTrip:rate(prev.returned,prev.trips),capped}
}
function checkSamples(r){
  assert.deepEqual(r.samples.map(x=>x.tick),[50,...Array.from({length:end/100},(_,k)=>(k+1)*100)])
  let last
  for(const {tick,logistics} of r.samples){
    assert.equal(logistics.length,2)
    for(const [i,l] of logistics.entries()){
      for(const k of ['dryTicks','stationTicks','priorityTrips','drops']){
        num(l.starvation[k],k)
        assert(l.starvation[k]>=(last?.logistics[i].starvation[k]??0),k+' decreased')
      }
      assert(l.starvation.dryTicks<=l.starvation.stationTicks)
      for(const key of Object.keys(l.fleet14))assert(['0','1','2','3'].includes(key))
      for(const k of [0,1,2,3]){
        const old=last?.logistics[i].fleet14[k]?.cap15,c=l.fleet14[k]?.cap15
        assert((c?.ticks??0)>=(old?.ticks??0),'cap count decreased')
        if(!c)continue
        assert(r.variant==='cap'&&k<2,'Unexpected cap on baseline or remote')
        for(const field of ['first','last','ticks','samples','queue','base','regular','expanded','goal'])num(c[field],field)
        assert(c.first>0&&c.first<=c.last&&c.last<=tick)
        assert(c.ticks>0&&c.ticks<=c.last-c.first+1)
        assert(c.ticks-(old?.ticks??0)<=tick-(last?.tick??0))
        if(old){
          assert.equal(c.first,old.first)
          if(c.ticks===old.ticks)assert.deepEqual(c,old)
          else assert(c.last>last.tick)
        }
        const t=r.stress.threshold
        assert(c.samples>=t.minSamples&&c.samples<240&&c.queue<=c.samples)
        assert(c.queue*t.queueDenominator>c.samples*t.queueNumerator)
        assert(c.regular<=c.base&&c.expanded>c.base)
        assert.equal(c.goal,Math.min(c.base,c.regular))
      }
    }
    last={tick,logistics}
  }
}
function validate(r,seed,variant){
  assert.equal(r.seed,seed);assert.equal(r.variant,variant)
  assert.equal(r.mode,'open');assert.equal(r.limit,end);assert.equal(r.end,end)
  assert.equal(r.engine,'4.3.4');assert.equal(r.processor,'4.4.3')
  assert.deepEqual(r.cuts,[]);assert(!('outage' in r))
  const g=plan.prepare(seed,'open',variant)
  assert.deepEqual(r.stress,g.stress)
  for(const k of ['terrain','coords','rooms','exits','controllers'])assert.deepEqual(r[k],g.world[k],k)
  const homes=g.players.map((p,i)=>[i?8:0,p.spawn,p.target,p.options])
  assert.deepEqual(r.players.map(p=>[p.room,p.spawn,p.target,p.options]),homes)
  const worldHash=sha(JSON.stringify([r.rooms,r.terrain,r.controllers,r.coords,r.exits,homes]))
  assert.deepEqual(r.moduleHashes,g.modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,sha(v)]))))
  assert.equal(r.frames[0].tick,1)
  assert.equal(r.frames.at(-1).tick,end)
  const downgrades=[[],[]]
  let last,regular=0
  for(const f of r.frames){
    const t=f.tick
    num(t,'tick');assert(t>(last?.tick||0)&&t<=end)
    if(t%50===0)assert.equal(t,50*(++regular),'Missing regular frame')
    assert.equal(f.rooms.length,9);assert.equal(f.scores.length,2)
    const alive=[0,0],away=[0,0],awayCars=[0,0],carried=[0,0],workers=[0,0]
    for(const [j,room] of f.rooms.entries()){
      for(const [k,x,y,n,i] of room.dots){
        assert(i===0||i===1)
        num(k,'role');num(x,'x');num(y,'y');num(n,'energy')
        assert(k<=5&&x<50&&y<50)
        assert.notEqual(r.terrain[j][50*y+x],'1','Unit inside a wall')
        alive[i]++;carried[i]+=n
        if(k===3)workers[i]++
        if(j!==r.players[i].room){away[i]++;if(k===1)awayCars[i]++}
      }
      for(const [x,y,n] of room.piles){
        num(x,'x');num(y,'y');num(n,'pile');assert(x<50&&y<50)
      }
      assert.equal(room.sources.length,r.coords[j].length)
      for(const n of room.sources)num(n,'source')
    }
    for(const [i,s] of f.scores.entries()){
      const prev=last?.scores[i]
      assert.equal(s.tick,t)
      for(const k of ['bank','stored','work','progress','rcl','extensions','roads'])num(s[k],k)
      assert.equal(s.warehouse,0);assert.equal(s.site,0)
      assert(s.rcl>0&&s.rcl<cumulative.length)
      assert(s.bank<=300&&s.stored<=50*s.extensions)
      assert(s.work>=workers[i]&&s.work<=5*workers[i],'Upgrade WORK mismatch')
      assert.equal(s.alive,alive[i]);assert.equal(s.carried,carried[i])
      assert.equal(s.away,away[i]);assert.equal(s.awayCars,awayCars[i])
      for(const k of ['upgrades','spent','returned','trips','harvested','remoteHarvest','mine0','mine1','reserveTicks','reserveEvents','build','repair']){
        num(s[k],k);assert(s[k]>=(prev?.[k]||0),k+' decreased at '+t)
      }
      assert.equal(s.spent%50,0,'Invalid spawn spend')
      if(!prev)assert.equal(s.spent,300)
      assert.equal(s.mine0+s.mine1,s.remoteHarvest)
      assert(s.remoteHarvest<=s.harvested&&s.trips<=s.returned&&s.reserveTicks<=t)
      const loss=s.downgradeLoss??0
      num(loss,'downgrade loss')
      if(prev?.rcl>s.rcl){
        assert.equal(prev.rcl,s.rcl+1)
        const cost=cumulative[prev.rcl]-cumulative[s.rcl]
        const diff=cost-Math.round(cost*.9)
        assert.equal(loss-(prev.downgradeLoss??0),diff)
        downgrades[i].push({tick:t,level:s.rcl,loss:diff})
      }else assert.equal(loss,prev?.downgradeLoss??0)
      assert.equal(s.upgrades,cumulative[s.rcl]+s.progress+loss,'Upgrade mismatch at '+t)
      const structures=f.rooms[r.players[i].room].structures
      const extensions=structures.filter(o=>o[2]==='extension'&&o[3]===i)
      assert.equal(extensions.length,s.extensions)
      assert.equal(extensions.reduce((n,o)=>n+o[4],0),s.stored)
      assert.equal(structures.filter(o=>o[2]==='road').length,s.roads)
      assert(!structures.some(o=>o[2].startsWith('storage')))
    }
    last=f
  }
  assert.equal(regular,end/50)
  for(const [i,p] of r.players.entries()){
    assert.deepEqual(p.stats,last.scores[i])
    assert.deepEqual(p.downgrades??[],downgrades[i])
    for(const level of [2,3,4,5])assert.equal(p.milestones['rcl'+level],r.frames.find(f=>f.scores[i].rcl>=level)?.tick)
    for(const [k,match] of [
      ['firstRoad',s=>s.roads>0],['firstExtension',s=>s.extensions>0],
      ['reserved',s=>s.reserveTicks>0],['firstReturn',s=>s.returned>0]
    ])assert.equal(p.milestones[k],r.frames.find(f=>match(f.scores[i]))?.tick,k)
  }
  checkSamples(r)
  return {worldHash,moduleHash:moduleDigest(g.modules),controllerSteps:g.players[0].steps[4]}
}

function filename(s,v,hash){
  assert(/^[0-9a-f]{40}$/.test(hash))
  return s+'-stress-'+v+'-'+hash.slice(0,10)+'.bin'
}
function table(result){
  const rows=[]
  for(const [seed,g] of Object.entries(result))for(const version of plan.variants){
    g[version].summary.forEach((s,i)=>rows.push({seed,version,side:i?'SE':'NW',...s}))
  }
  return [Object.keys(rows[0]).join(','),...rows.map(row=>Object.values(row).join(','))].join('\n')+'\n'
}
function build(dir,verify=false,raw=false,logfile=file){
  const dest=name=>path.join(dir,name)
  if(!verify)fs.mkdirSync(dir,{recursive:true})
  const saved=verify?JSON.parse(fs.readFileSync(dest('stress.json'))):null
  const result={}
  for(const seed of plan.seeds){
    const group=result[seed]={}
    for(const v of plan.variants){
      let r,bin,sourceHash
      if(verify){
        const entry=saved[seed][v]
        assert.equal(entry.path,filename(seed,v,entry.hash))
        assert(/^[0-9a-f]{64}$/.test(entry.sourceHash))
        bin=fs.readFileSync(dest(entry.path))
        assert.equal(gitHash(bin),entry.hash)
        r=JSON.parse(z.gunzipSync(bin))
        sourceHash=entry.sourceHash
        if(raw){
          const src=fs.readFileSync(logfile(seed,v))
          assert.equal(sha(src),sourceHash)
          assert.deepEqual(r,compact(JSON.parse(src)))
        }
      }else{
        const src=fs.readFileSync(logfile(seed,v))
        sourceHash=sha(src)
        r=compact(JSON.parse(src))
      }
      const meta=validate(r,seed,v)
      if(group.v14b)assert.equal(meta.worldHash,group.v14b.worldHash)
      const summary=[0,1].map(i=>summarize(r,i))
      if(!verify)bin=z.gzipSync(JSON.stringify(r),{level:8})
      const hash=gitHash(bin),name=filename(seed,v,hash)
      if(!verify&&!fs.existsSync(dest(name)))fs.writeFileSync(dest(name),bin,{flag:'wx'})
      assert.equal(gitHash(fs.readFileSync(dest(name))),hash)
      group[v]={...meta,end:r.end,path:name,hash,sourceHash,size:bin.length,summary}
    }
  }
  const csv=table(result)
  if(verify){
    assert.deepEqual(saved,result)
    assert.equal(fs.readFileSync(dest('stress.csv'),'utf8').replaceAll('\r\n','\n'),csv)
  }else{
    fs.writeFileSync(dest('stress.csv'),csv)
    fs.writeFileSync(dest('stress.json'),JSON.stringify(result,null,2)+'\n')
  }
  return result
}
if(require.main===module){
  const [dir,...options]=process.argv.slice(2)
  assert(dir&&!dir.startsWith('--')&&options.every(k=>['--verify','--raw'].includes(k)),
    'node stress/pack.cjs <directory> [--verify] [--raw]')
  const result=build(path.resolve(dir),options.includes('--verify'),options.includes('--raw'))
  console.log(table(result).trim())
}
module.exports={build,validate,summarize,table,file}
