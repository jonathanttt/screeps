'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const modules=require('./modules.cjs')
process.chdir(__dirname)
const plans=require('./plans.json')
const table=[]
const fields='rcl progress upgrades harvested remoteHarvest returned build spent bank roads extensions reservation'.split(' ')
const report=fields.concat(['homeHarvest','trips','remoteSpent','repair','passive','loss','stored','carried','buried','pile','reserveEvents'])
const times=new Set(plans.flatMap(({id})=>{
  const d=JSON.parse(fs.readFileSync('results/'+id+'.json','utf8'))
  return Object.values(d.milestones)
}))
const select=(row,keys)=>Object.fromEntries(keys.map(k=>[k,row[k]]))
const names={m:'主房礦工',c:'主房搬運',u:'主房升級',rm:'鄰房礦工',rc:'跨房運輸',ru:'增援升級',rb:'築路工',r:'預約員'}
function roster(d,p){
  const groups=new Map()
  let total=0
  for(const [name,raw,cost,t] of d.bodies){
    const id=name.split('-')[0].replace(/\d+$/,'')
    const job=id==='rx'?(p.hybridSelf?'採運兼升級':'自採自運'):id==='u'&&p.apprentice?'升級與支援':names[id]
    assert(job&&t>0&&t<=d.stats.tick,name)
    const parts=raw.split(' ')
    assert.equal(cost,parts.reduce((n,k)=>n+({work:100,carry:50,move:50,claim:600})[k],0))
    total+=cost
    const body=[...new Set(parts)].map(k=>parts.filter(v=>v===k).length+' '+k.toUpperCase()).join(' · ')
    const key=job+body
    if(!groups.has(key))groups.set(key,[job,body,cost,0])
    groups.get(key)[3]++
  }
  assert.equal(total,d.stats.spent)
  return [...groups.values()]
}
function validateTracks(d,samples){
  const crossing={pass:0,bypass:0}
  for(const [j,segments] of d.tracks.entries()){
    const tiles=d.terrain[j]
    assert.equal(tiles.length,2500)
    if(d.plan.terrain){
      assert.equal(tiles.split('1').length-1,675)
      assert.equal(tiles.split('2').length-1,225)
    }
    const active=new Uint16Array(samples.length+1)
    for(const path of segments){
      assert(path.length>=3&&path.length%2===1)
      for(let k=1,t=path[0];k<path.length;k+=2,t++){
        const x=path[k],y=path[k+1]
        assert(x>=0&&y>=0&&x<50&&y<50&&t>0&&t<=samples.length)
        assert.notEqual(tiles[y*50+x],'1')
        active[t]++
        if(k===1)continue
        assert(Math.max(Math.abs(x-path[k-2]),Math.abs(y-path[k-1]))<=1)
        if(d.plan.terrain&&!j&&x===43&&path[k-2]!==43)crossing[y===25||y===26?'pass':'bypass']++
      }
    }
    for(const s of samples)assert.equal(active[s.tick],j?s.east:s.alive-s.east)
  }
  return crossing
}
function load(entry){
  const {id,plan:p}=entry
  const get=ext=>fs.readFileSync('results/'+id+ext,'utf8')
  const d=JSON.parse(get('.json'))
  const {milestones:m,stats}=d
  assert.equal(d.id,id)
  assert.equal(d.engine,'4.3.4')
  assert.equal(d.processor,'4.4.3')
  assert.deepEqual(d.plan,p)
  assert.equal(d.hash,crypto.createHash('sha256').update(JSON.stringify(modules(entry))).digest('hex'),id+' source changed')
  assert.equal(d.firstError,null)
  assert.deepEqual(d.rooms,['W2N2','W1N2'])
  assert.deepEqual(d.coords,[[[17,21],[35,18]],[[4,21],[5,29]]])
  assert.deepEqual(d.controllers,[[25,34],[12,25]])
  for(let y=0;y<50;y++)for(let j=0;j<2;j++){
    assert.equal(Number(d.terrain[j][y*50+(j?0:49)]),y>=23&&y<=27?0:1)
  }
  const [header,...lines]=get('.csv').trim().split(/\r?\n/)
  const keys=header.split(',')
  let prev
  const samples=lines.map((l,i)=>{
    const s=Object.fromEntries(l.split(',').map((v,j)=>[keys[j],Number(v)]))
    assert.equal(s.tick,i+1)
    assert.equal(s.errors,0)
    assert.equal(s.upgrades,(s.rcl===3?45200:s.rcl===2?200:0)+s.progress)
    assert.equal(s.harvested,s.homeHarvest+s.remoteHarvest)
    assert.equal(s.harvested+300+s.passive,s.loss+s.spent+s.upgrades+s.bank+s.carried+s.buried+s.pile+s.build+s.stored+s.repair)
    assert(s.passive>=0&&s.passive<=s.tick)
    assert(s.returned<=s.remoteHarvest)
    assert(s.build>=300*s.roads+3000*s.extensions)
    assert(s.extensions<=(s.rcl===1?0:s.rcl===2?5:10))
    if(s.reservation)assert(s.rcl===3&&s.extensions>=7&&s.reserveEvents>0)
    if(prev)for(const k of ['upgrades','homeHarvest','remoteHarvest','trips','returned','build','spent','reserveEvents'])assert(s[k]>=prev[k])
    prev=s
    return s
  })
  assert.equal(samples.find(s=>s.rcl===3).tick,m.rcl3)
  assert.equal(samples.find(s=>s.rcl===2).tick,m.rcl2)
  assert.deepEqual(samples.at(-1),stats)
  for(const [t,s] of Object.entries(d.checkpoints))assert.deepEqual(samples[t-1],s)
  for(const [field,k] of Object.entries({firstCross:'east',remoteStart:'remoteHarvest',firstReturn:'returned',firstRoad:'roads',firstExtension:'extensions',reserved:'reservation'})){
    assert.equal(samples.find(s=>s[k]>0)?.tick,m[field])
  }
  if(p.remoteSources)assert(m.firstCross<m.remoteStart&&m.remoteStart<m.firstReturn&&stats.returned>0)
  if(p.reserve)assert(m.reserved>m.claimSpawn&&m.claimSpawn>m.rcl3&&stats.extensions===7,id+' reservation')
  if(p.roads)assert.equal(stats.roads,p.roadLength)
  const frames=d.frames.map(f=>{
    const s=samples[f.tick-1]
    assert.equal(f.rooms.length,2)
    assert.equal(s.alive,f.rooms.reduce((n,r)=>n+r.dots.length,0))
    assert.equal(s.east,f.rooms[1].dots.length)
    for(const room of f.rooms)assert.equal(room.sources.length,2)
    return {...f,...select(s,fields)}
  })
  assert.equal(frames.at(-1).tick,stats.tick)
  assert(frames.some(f=>f.tick===2000))
  for(const tick of Object.values(m))assert(frames.some(f=>f.tick===tick))
  const sameTick={}
  for(const t of times)if(t<=stats.tick&&!frames.some(f=>f.tick===t))
    sameTick[t]={tick:t,...select(samples[t-1],fields)}
  const baseline=!p.remoteSources
  if(id==='f1')assert.equal(m.rcl3,2982)
  const map=p.terrain||'plain',bodies=roster(d,p),crossing=validateTracks(d,samples)
  const roleStats=d.roleStats||{apprenticeHarvest:0,hybridHarvest:0,hybridUpgraded:0}
  if(p.hybridBody)assert.equal(roleStats.hybridHarvest,stats.remoteHarvest)
  if(p.hybridSelf)assert(roleStats.hybridUpgraded>0)
  if(p.apprentice)assert(roleStats.apprenticeHarvest>0)
  const pathName=({short:'優先短路徑',dry:'繞開沼澤',load:'依載重選路'})[p.pathMode]
  const role=p.hybridBody?(p.hybridSelf?'採運兼升級':'自採自運'):p.apprentice?'升級工補礦':''
  const mining=baseline?'只採主房':p.remoteSources===1?'鄰房單礦':'鄰房雙礦'
  const logistics=baseline?'本地直送':pathName||role||(p.handoff?'直交':'卸貨')+' · 每礦 '+p.remoteHaulers+' 車'
  const roads=p.roads?'鋪 '+p.roadLength+' 格':'不鋪路'
  const reserve=p.reserve?(p.reserveEarly?'RCL 2 預建':'RCL 3 開建'):'不預約'
  const label=id==='f1'?'V6 F1':id.toUpperCase()+' · '+(baseline?'V6 F1 同圖對照':p.reserve?reserve:p.roads?roads:
    [role,pathName].filter(Boolean).join(' · ')||(p.handoff?'跨房直交':p.interleave?'雙線輪派':mining))
  const description=baseline?'同樣開放東側出口，沿用 V6 F1，所有工人都留在主房。':
    (p.hybridBody?'T'+p.remoteAt+' 起派 '+p.hybridCount+' 名 '+p.hybridBody+' 跨房採運。'+
      (p.hybridSelf?'自行升級，累計貢獻 '+roleStats.hybridUpgraded+' 點。':'另派 '+p.remoteUpgraders+' 名升級工。'):
      'T'+p.remoteAt+' 起外派，每礦 '+p.remoteMiners+' 礦工，主房增加 '+p.remoteUpgraders+' 名升級工。')+
    (p.apprentice?p.apprentice+' 名升級工先補礦，採得 '+roleStats.apprenticeHarvest+' 能源。'+
      (p.lightRanks===1?'第三礦位接班改用輕型礦工。':p.lightRanks===2?'第三礦位一律輕型。':'')+
      (p.courier?'另有一名升級工先搬貨。':''):'')+
    (p.remoteSpawn?'回程可補基地。':'直接送往控制器。')+
    (pathName?pathName+'，'+(p.roads?'依實際車流選擇鋪路格。':'')+'進入山口 '+crossing.pass+' 次，進入外側繞道 '+crossing.bypass+' 次。':'')+
    (p.reserve?'T'+m.reserved+' 首次預約成功。':'')
  const plan={mining,logistics,roads,reserve}
  const row={id,map,parent:entry.parent,rcl2:m.rcl2,rcl3:m.rcl3,firstCross:m.firstCross,remoteStart:m.remoteStart,firstReturn:m.firstReturn,
    pathMode:p.pathMode,...crossing,hybridBody:p.hybridBody,hybridCount:p.hybridCount,hybridSelf:+!!p.hybridSelf,
    apprentice:p.apprentice,lightRanks:p.lightRanks,courier:+!!p.courier,...roleStats,
    firstRoad:m.firstRoad,firstExtension:m.firstExtension,claimSpawn:m.claimSpawn,reserved:m.reserved,end:stats.tick,
    remoteSources:p.remoteSources||0,remoteMiners:p.remoteMiners||0,remoteHaulers:p.remoteHaulers||0,remoteUpgraders:p.remoteUpgraders||0,
    remoteAt:p.remoteAt,remoteEnd:p.remoteEnd,headStart:p.headStart||0,remoteSpawn:+!!p.remoteSpawn,roadLength:p.roadLength||0,
    reserve:+!!p.reserve,reserveEarly:+!!p.reserveEarly,reserveEarlyAt:p.reserveEarlyAt,handoff:p.handoff||0,interleave:+!!p.interleave}
  for(const k of report){
    row[k+'2000']=samples[1999][k]
    row[k+'AtRCL3']=samples[m.rcl3-1][k]
    row[k]=stats[k]
  }
  table.push({...row,errors:stats.errors,sha256:d.hash})
  return {id,label,description,plan,baseline,map,terrain:d.terrain,tracks:d.tracks,bodies,roleStats,crossing,milestones:m,frames,stats,sameTick}
}
const runs=plans.map(load).sort((a,b)=>a.milestones.rcl3-b.milestones.rcl3||a.id.localeCompare(b.id))
assert.equal(new Set(runs.map(r=>r.id)).size,plans.length)
table.sort((a,b)=>a.rcl3-b.rcl3||a.id.localeCompare(b.id))
const keys=Object.keys(table[0])
// Encode runs of identical steps, including waits. Do not interpolate across
// time or room boundaries. Round-trip every recorded position before export.
function encode(track){
  let steps=''
  for(let k=3;k<track.length;k+=2){
    const dx=track[k]-track[k-2],dy=track[k+1]-track[k-1]
    steps+=String.fromCharCode(65+(dy+1)*3+dx+1)
  }
  return [...track.slice(0,3),steps.replace(/([A-I])\1+/g,(s,c)=>c+s.length)]
}
function decode([tick,x,y,steps]){
  const out=[tick,x,y]
  for(const [,letter,count] of steps.matchAll(/([A-I])(\d*)/g)){
    const direction=letter.charCodeAt(0)-65
    for(let i=0;i<(Number(count)||1);i++){
      x+=direction%3-1
      y+=Math.floor(direction/3)-1
      out.push(x,y)
    }
  }
  return out
}
for(const run of runs){
  for(const room of run.tracks)for(const [i,track] of room.entries()){
    const encoded=encode(track)
    assert.deepEqual(decode(encoded),track)
    room[i]=encoded
  }
}
fs.writeFileSync('../../docs/v7-results.csv',keys.join(',')+'\n'+table.map(r=>keys.map(k=>r[k]).join(',')).join('\n')+'\n')
fs.writeFileSync('../../docs/v7-data.js','window.V7DATA='+JSON.stringify({runs})+'\n'+
  'for(const run of window.V7DATA.runs)run.tracks=run.tracks.map(room=>room.map('+decode.toString()+'))\n')
console.log(runs.length,'verified, fastest:',runs[0].id,runs[0].milestones.rcl3)
