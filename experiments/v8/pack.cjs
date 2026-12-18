'use strict'
// Package only complete, independently verified engine logs. The dashboard
// replays recorded positions, not a simulation of the planned paths.
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const modules=require('./modules.cjs')
const plans=require('./plans.json'),seeds=require('./seeds.json')
process.chdir(__dirname)
const digest=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex')
const select=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]]))
const geography='terrain coords controllers exits spawn routes steps costs score candidateCount'.split(' ')
const events='rcl2 rcl3 firstCross remoteStart firstReturn firstRoad firstExtension reserved'.split(' ')
const fields='rcl progress upgrades harvested remoteHarvest returned build spent bank roads extensions reservation switches multiWorkers'.split(' ')
const report=fields.concat('homeHarvest trips remoteSpent repair passive loss stored carried buried pile reserveEvents alive east'.split(' '))
const monotone='upgrades homeHarvest remoteHarvest trips returned spent remoteSpent switches multiWorkers'.split(' ')
const read=(id,ext)=>fs.readFileSync('results/'+id+ext,'utf8')
const originals=plans.map(e=>JSON.parse(read(e.id,'.json')))
const times=new Set(originals.flatMap(d=>[...Object.values(d.milestones),d.stats.tick]))
const rows=[]
const jobs={m:'主房礦工',c:'主房搬運',u:'主房升級',w:'主房兼職',rm:'鄰房礦工',rc:'跨房搬運',ru:'增援升級',rw:'跨房兼職'}
function roster(d) {
  const groups=new Map(),unique=new Set()
  let spent=0,remoteSpent=0
  for(const [name,raw,cost,tick] of d.bodies) {
    const role=name.match(/^r?[mcuw]/)?.[0]
    assert(jobs[role] && !unique.has(name) && tick>0 && tick<=d.stats.tick,name)
    unique.add(name)
    const parts=raw.split(' ')
    assert.equal(cost,parts.reduce((n,k)=>n+({work:100,carry:50,move:50})[k],0))
    spent+=cost
    if(role[0]==='r') remoteSpent+=cost
    const body=[...new Set(parts)].map(k=>parts.filter(v=>v===k).length+' '+k.toUpperCase()).join(' · ')
    const key=role+body
    if(!groups.has(key)) groups.set(key,[jobs[role],body,cost,0])
    groups.get(key)[3]++
  }
  assert.equal(spent,d.stats.spent,d.id)
  assert.equal(remoteSpent,d.stats.remoteSpent,d.id)
  return [...groups.values()]
}
function samplesOf(d) {
  const [head,...lines]=read(d.id,'.csv').trim().split(/\r?\n/)
  const keys=head.split(',')
  assert.deepEqual(keys,Object.keys(d.stats))
  let prev
  const samples=lines.map((line,i)=>{
    const cells=line.split(',')
    assert.equal(cells.length,keys.length)
    const s=Object.fromEntries(cells.map((v,k)=>[keys[k],Number(v)]))
    assert(Object.values(s).every(v=>Number.isSafeInteger(v)&&v>=0),d.id+' tick '+s.tick)
    assert.equal(s.tick,i+1)
    assert.equal(s.errors,0)
    assert.equal(s.upgrades,(s.rcl===3?45200:s.rcl===2?200:0)+s.progress)
    assert.equal(s.harvested,s.homeHarvest+s.remoteHarvest)
    assert.equal(s.harvested+300+s.passive,s.loss+s.spent+s.upgrades+s.bank+s.carried+s.buried+s.pile+s.build+s.stored+s.repair)
    assert(s.passive<=s.tick && s.bank<=300 && s.returned<=s.remoteHarvest)
    assert(s.multiWorkers<=s.switches && s.multiWorkers<=d.bodies.length)
    assert(s.remoteSpent<=s.spent && s.east<=s.alive)
    if(prev) for(const k of monotone) assert(s[k]>=prev[k],d.id+' '+k+' '+s.tick)
    prev=s
    return s
  })
  assert.deepEqual(samples.at(-1),d.stats)
  const m=d.milestones
  assert.equal(samples.length,m.rcl3 ? Math.max(2000,m.rcl3) : 4800,d.id+' stop tick')
  for(const [key,k] of Object.entries({rcl2:'rcl',rcl3:'rcl',firstCross:'east',remoteStart:'remoteHarvest',
      firstReturn:'returned',firstRoad:'roads',firstExtension:'extensions',reserved:'reservation'})) {
    const target=key==='rcl2'?2:key==='rcl3'?3:1
    assert.equal(samples.find(s=>s[k]>=target)?.tick,m[key],d.id+' '+key)
  }
  for(const [t,s] of Object.entries(d.checkpoints)) assert.deepEqual(samples[t-1],s)
  return samples
}
// RLE of the nine possible per-tick deltas, split at all room changes.
// The decoder is also embedded in the browser bundle.
function encode(track) {
  let steps=''
  for(let k=3;k<track.length;k+=2) {
    const dx=track[k]-track[k-2],dy=track[k+1]-track[k-1]
    assert(Math.abs(dx)<=1 && Math.abs(dy)<=1)
    steps+=String.fromCharCode(65+(dy+1)*3+dx+1)
  }
  return [...track.slice(0,3),steps.replace(/([A-I])\1+/g,(s,c)=>c+s.length)]
}
function decode([tick,x,y,steps]) {
  const path=[tick,x,y]
  for(const [,letter,count] of steps.matchAll(/([A-I])(\d*)/g)) {
    const d=letter.charCodeAt(0)-65
    for(let n=Number(count)||1;n>0;n--) {
      x+=d%3-1
      y+=Math.floor(d/3)-1
      path.push(x,y)
    }
  }
  return path
}
function packTracks(d,samples) {
  assert.equal(d.tracks.length,2)
  return d.tracks.map((room,j)=>{
    const tiles=d.terrain[j],active=new Uint16Array(samples.length+1)
    const positions=new Map(d.frames.map(f=>[f.tick,[]]))
    const encoded=room.map(track=>{
      assert(track.length>=3 && track.length%2===1)
      for(let i=1,t=track[0];i<track.length;i+=2,t++) {
        const x=track[i],y=track[i+1]
        assert(t>=1&&t<=samples.length&&x>=0&&y>=0&&x<50&&y<50)
        assert.notEqual(tiles[y*50+x],'1')
        active[t]++
        positions.get(t)?.push(y*50+x)
      }
      const result=encode(track)
      assert.deepEqual(decode(result),track)
      return result
    })
    for(const s of samples) assert.equal(active[s.tick],j?s.east:s.alive-s.east)
    for(const f of d.frames) {
      const dots=f.rooms[j].dots.map(([,x,y])=>y*50+x)
      assert.deepEqual(positions.get(f.tick).sort(),dots.sort(),d.id+' '+f.tick)
    }
    return encoded
  })
}
function explain(entry,p) {
  const adaptive=p.strategy==='adaptive', flex=adaptive?p.pioneer:p.flex
  const site=({center:'中心對照',local:'主房均衡',trade:'跨房優先',upgrade:'靠近控制器',rush:'靠近礦點'})[p.site]
  const route=({short:'優先短路徑',dry:'避開沼澤',load:'依載重選路'})[p.path||'load']
  const design=({quick:'機動配裝',lean:'節能配裝',buffer:'容量配裝'})[p.design]
  const body=design || (p.pair?'單 WORK＋小車':adaptive?'雙 WORK＋小車':'雙 WORK＋中車')
  const work=adaptive?'動態調車兼採礦':flex?'先採礦再升級':'固定分工'
  const mining=['只採主房','加採鄰房一礦','加採鄰房雙礦'][p.remoteSources]
  assert(site&&route&&mining)
  const equipment={
    quick:'配裝優先考慮搬運車的移動能力與補位礦工的滿載速度。',
    lean:'依估計運距將一般搬運車的成本上限設為 200 或 300，補位礦工也偏好低成本。',
    buffer:'配裝提高補位礦工的攜帶容量權重，每隻最多計入 100 容量。'
  }
  const intro=design?equipment[p.design]:p.pair?'開局以 200 孵化礦工，剩下 100 孵化首車。':
    '開局以 300 孵化礦工，可先自行回運，首車成本 '+(adaptive?100:200)+'。'
  const dispatch=adaptive?'空車依各礦車數、存量與礦量重新分配。':'每車固定服務一座礦，依庫存與距離選卸貨點。'
  const duty=flex?'前兩名升級工可先補採，專職礦工接手後再升級。':'升級工不兼採礦。'
  const limit=p.retireAt?'自第 '+p.retireAt+' tick 起停止補員。':''
  const mode=design?design:entry.baseline?'中心選址':adaptive?'動態調車':entry.parent?mining+' · '+route:site
  const description=mining+'，升級工上限 '+p.upgraders+' 名。'+intro+dispatch+
    '車隊按估計路程配置，數量係數 '+p.fleet+'。'+duty+limit
  return {label:entry.id.toUpperCase()+' · '+mode,description,plan:{site,route,body,work}}
}
function load(entry,index) {
  const d=originals[index], {id}=entry, p=modules.expand(entry)
  const {stats,milestones:m}=d
  assert.equal(d.id,id)
  assert.equal(d.engine,'4.3.4')
  assert.equal(d.processor,'4.4.3')
  assert.equal(d.firstError,null)
  assert.deepEqual(d.rooms,['W2N2','W1N2'])
  assert.deepEqual(d.plan,p,id+' expanded plan')
  assert.equal(d.hash,digest(modules(entry,p)),id+' source changed')
  for(const key of ['terrain','coords','controllers']) assert.deepEqual(d[key],p[key],id+' '+key)
  const samples=samplesOf(d)
  const frameTimes=new Set()
  const frames=d.frames.map(f=>{
    assert(f.tick>=1&&f.tick<=stats.tick&&!frameTimes.has(f.tick))
    frameTimes.add(f.tick)
    const s=samples[f.tick-1]
    assert.equal(f.rooms.length,2)
    assert.equal(f.rooms.flatMap(r=>r.dots).length,s.alive)
    assert.equal(f.rooms[1].dots.length,s.east)
    assert.equal(f.rooms.flatMap(r=>r.dots).reduce((n,c)=>n+c[3],0),s.carried)
    assert.equal(f.rooms.flatMap(r=>r.piles).reduce((n,p)=>n+p[2],0),s.pile)
    for (const room of f.rooms) assert.equal(room.sources.length,2)
    return {...f,...select(s,fields)}
  })
  assert.equal(frames.at(-1).tick,stats.tick)
  for(const t of [1,1999,2000,...Object.values(m)]) assert(frameTimes.has(t),id+' frame '+t)
  const sameTick={}
  for(const t of times) if(t<=stats.tick&&!frameTimes.has(t))
    sameTick[t]={tick:t,...select(samples[t-1],fields)}
  const bodies=roster(d), map=String(p.seed), baseline=!!entry.baseline
  assert.equal(baseline,id==='s'+(seeds.indexOf(p.seed)+1)+'1')
  const row={id,map,seed:p.seed,parent:entry.parent,baseline:+baseline,
    strategy:p.strategy,design:p.design,retireAt:p.retireAt,site:p.site,path:p.path||'load',pair:+!!p.pair,remoteSources:p.remoteSources,
    fleet:p.fleet,upgraders:p.upgraders,flex:+!!p.flex,pioneer:+!!p.pioneer,
    spawnX:p.spawn[0],spawnY:p.spawn[1],score:p.score,candidateCount:p.candidateCount}
  for(let k=0;k<5;k++){row['steps'+k]=p.steps[k];row['cost'+k]=p.costs[k]}
  Object.assign(row,select(m,events),{end:stats.tick})
  for(const key of report) {
    row[key+'2000']=samples[1999][key]
    row[key+'AtRCL3']=m.rcl3?samples[m.rcl3-1][key]:null
    row[key]=stats[key]
  }
  const trackSha256=digest(d.tracks)
  rows.push({...row,errors:stats.errors,sha256:d.hash,trackSha256})
  return {id,map,baseline,parent:entry.parent,strategy:p.strategy,...explain(entry,p),
    ...select(p,geography),tracks:packTracks(d,samples),bodies,milestones:m,frames,stats,sameTick,
    sha256:d.hash,trackSha256}
}
const runs=plans.map(load)
assert.equal(new Set(runs.map(r=>r.id)).size,plans.length)
for (const seed of seeds) assert.equal(runs.filter(r=>r.map===String(seed)&&r.baseline).length,1)
const compare=(a,b)=>seeds.indexOf(a.seed)-seeds.indexOf(b.seed)||
  (a.rcl3||Infinity)-(b.rcl3||Infinity)||b.upgrades2000-a.upgrades2000||a.id.localeCompare(b.id)
rows.sort(compare)
const rank=new Map(rows.map((r,i)=>[r.id,i]))
runs.sort((a,b)=>rank.get(a.id)-rank.get(b.id))
const keys=Object.keys(rows[0])
const csv=[keys.join(','),...rows.map(row=>{
  assert.deepEqual(Object.keys(row),keys)
  const cells=keys.map(k=>row[k]??'')
  assert(cells.every(v=>!/[,"\r\n]/.test(String(v))))
  return cells.join(',')
})].join('\n')+'\n'
fs.writeFileSync('../../docs/v8-results.csv',csv)
fs.writeFileSync('../../docs/v8-data.js','window.V8DATA='+JSON.stringify({runs})+'\n'+
  'for(const run of window.V8DATA.runs)run.tracks=run.tracks.map(room=>room.map('+decode.toString()+'))\n')
console.log(runs.length,'runs verified,',runs.filter(r=>r.milestones.rcl3).length,'reached RCL 3')
