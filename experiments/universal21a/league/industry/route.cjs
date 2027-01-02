'use strict'
// node route.cjs checks the published routes offline. --live fetches a new
// public snapshot and writes it only to stdout. No game intents or API token.
const assert=require('node:assert/strict')
const fixture=require('../../../universalc/fixture-84965224.json')
const names=['E53N17','E53N16']
const terrain=names.map(r=>fixture.rooms[r].terrain[0].terrain).join('')
const idx=(room,x,y)=>room*2500+y*50+x
const xy=k=>[k%50,Math.floor(k/50)%50]
const adj=k=>[k-51,k-50,k-49,k-1,k+1,k+49,k+50,k+51]
const walls=names.flatMap((n,i)=>fixture.rooms[n].a.objects.filter(o=>o.type==='constructedWall').map(o=>idx(i,o.x,o.y)))
const same=(a,b)=>assert.deepEqual(a.slice().sort((x,y)=>x-y),b.slice().sort((x,y)=>x-y))
async function live(){
  async function get(q){
    const r=await fetch('https://screeps.com/api/game/'+q,{signal:AbortSignal.timeout(12000)})
    assert(r.ok)
    const d=await r.json()
    assert(d.ok)
    return d
  }
  const time=async()=> (await get('time?shard=shard3')).time
  const start=await time(),rooms=[]
  for(const [i,name] of names.entries()){
    const {objects}=await get('room-objects?shard=shard3&room='+name)
    const coords=t=>objects.filter(o=>o.type===t).map(o=>idx(i,o.x,o.y))
    same(coords('constructedWall'),walls.filter(k=>Math.floor(k/2500)===i))
    for(const t of ['controller','source'])
      same(coords(t),fixture.rooms[name].a.objects.filter(o=>o.type===t).map(o=>idx(i,o.x,o.y)))
    const ctrl=objects.find(o=>o.type==='controller'),m=objects.find(o=>o.type==='mineral')
    const allowed=['controller','source','constructedWall','mineral','terminalNode','creep','energy','road',
      'spawn','storage','tower','extension','container','constructionSite','tombstone','ruin']
    for(const o of objects)assert(allowed.includes(o.type),'recheck passability of '+o.type)
    rooms.push({name,owned:!!ctrl.user,reserved:!!ctrl.reservation,mineral:m.mineralType,
      ore:[m.x,m.y],spawn:coords('spawn').map(xy),roads:coords('road').sort((a,b)=>a-b).map(xy),
      structures:['tower','storage','extension'].flatMap(t=>coords(t).map(xy))})
  }
  return {terrainTick:fixture.t,start,end:await time(),rooms}
}

function solve(snapshot){
  const [home,south]=snapshot.rooms
  assert.equal(home.spawn.length,1)
  assert.equal(south.spawn.length,0)
  const block=new Set(walls),roads=new Set()
  for(const [i,r] of snapshot.rooms.entries()){
    for(const pt of [...r.spawn,...r.structures,r.ore])block.add(idx(i,...pt))
    for(const pt of r.roads)roads.add(idx(i,...pt))
    for(const o of fixture.rooms[r.name].a.objects)
      if(['controller','source','terminalNode'].includes(o.type))block.add(idx(i,o.x,o.y))
  }
  const pass=k=>!block.has(k)&&(!(terrain[k]&1)||roads.has(k))
  const inner=k=>xy(k).every(d=>d>0&&d<49)&&pass(k)
  const targets={}
  for(const o of fixture.rooms[south.name].a.objects)if(['controller','source'].includes(o.type))
    targets[o.type==='controller'?'controller':o.y<25?'northSource':'southSource']=idx(1,o.x,o.y)
  targets[south.mineral]=idx(1,...south.ore)
  assert.equal(Object.keys(targets).length,4)
  // Distances measured between adjacent working squares. Never walk along a
  // border. One move into the south exit lands on the opposite border at same x.
  const exits=[]
  for(let x=1;x<49;x++)if(pass(2450+x)&&pass(2500+x))exits.push(x)
  function neighbors(k,north){
    const ns=adj(k).filter(inner)
    if(north&&k>=2550&&k<2600)
      for(const x of exits)if(Math.abs(x-k%50)<=1)ns.push(2450+x)
    if(!north&&k>=2400&&k<2450)
      for(const x of exits)if(Math.abs(x-k%50)<=1)ns.push(2500+x)
    if(k>=2450&&k<2500)return ns.filter(n=>n<2450)
    if(k>=2500&&k<2550)return ns.filter(n=>n>2550)
    return ns
  }
  // Integer bucket Dijkstra. Optional swamp cost models a loaded 1:1 hauler.
  function distances(start,weighted,north=false){
    const d=new Float64Array(5000).fill(Infinity),prev=new Int32Array(5000).fill(-1)
    const buckets=[adj(start).filter(inner)]
    for(const k of buckets[0])d[k]=0
    for(let i=0;i<buckets.length;i++)for(const k of buckets[i]||[]){
      if(d[k]!==i)continue
      for(const n of neighbors(k,north)){
        if(n===start)continue
        const dest=n>=2500&&n<2550?n-50:n>=2450&&n<2500?n+50:n
        const cost=weighted&&!roads.has(dest)&&(terrain[dest]&2)?5:1
        if(d[n]<=i+cost)continue
        d[n]=i+cost
        prev[n]=k
        ;(buckets[d[n]] ||= []).push(n)
      }
    }
    return function route(to){
      const end=adj(to).filter(inner).sort((a,b)=>d[a]-d[b])[0]
      assert(Number.isFinite(d[end]))
      let steps=-1,exit=null
      for(let p=end;p>=0;p=prev[p]){
        steps++
        if(p>=2450&&p<2550)exit=p%50
      }
      return {steps,cost:d[end],exit}
    }
  }
  // Rank by lower-bound local distances. Dijkstra recomputes exact paths for
  // the winning site, treating the future spawn as an obstacle.
  const keys=Object.keys(targets)
  const fields=keys.map(key=>distances(targets[key],false))
  const pool=[]
  for(let x=5;x<=44;x++)for(let y=5;y<=44;y++){
    const k=idx(1,x,y)
    if(terrain[k]!=='0'||!inner(k)||roads.has(k)||adj(k).filter(inner).length<6)continue
    let open=0
    for(let a=x-4;a<=x+4;a++)for(let b=y-4;b<=y+4;b++)
      if(inner(idx(1,a,b))&&!roads.has(idx(1,a,b)))open++
    if(open<46)continue
    const loc=Object.fromEntries(keys.map((key,j)=>[key,fields[j](k).steps]))
    const a=loc.northSource,b=loc.southSource
    const score=a+b+Math.max(a,b)+loc.controller+0.1*loc[south.mineral]
    pool.push({xy:[x,y],freeWithin4:open-1,score:Math.round(score*10)/10})
  }
  pool.sort((a,b)=>a.score-b.score||b.freeWithin4-a.freeWithin4)
  function routes(room,origin){
    block.add(idx(room,...origin))
    const raw=distances(idx(room,...origin),false),cost=distances(idx(room,...origin),true)
    return Object.fromEntries(keys.map(key=>{
      const k=targets[key],min=raw(k),haul=cost(k)
      const back=distances(k,true,!room)(idx(room,...origin))
      return [key,{xy:xy(k),steps:min.steps,exitX:min.exit,haulSteps:haul.steps,haulCost:haul.cost,haulExitX:haul.exit,
        returnSteps:back.steps,returnCost:back.cost,returnExitX:back.exit}]
    }))
  }
  const remote=routes(0,home.spawn[0]),candidate=pool[0],local=routes(1,candidate.xy)
  for(const key of keys)assert(remote[key].exitX&&local[key].exitX===null)
  return {snapshot,remote,candidates:pool.length,candidate,local,
    assumptions:[
      '兩端皆取相鄰可站格，八向走，跨界同 x，僅計單程移動。控制器以 CLAIM 距離估計。',
      'steps 為最短步數。haulCost 是從基地送出，returnCost 是運回基地，兩者皆用滿載 CARRY 與 MOVE 一比一，平地與道路計 1、沼澤計 5 的路徑成本，包含末格疲勞。',
      '候選限平地，距邊界至少 5 格、相鄰可走至少 6 格、半徑 4 內另有 45 格可走且無路。評分為兩礦步數和加較遠礦步數、控制器步數和 L 步數的十分之一，越低越好。',
      '採用既有地形與公開建築，保守避開 terminalNode。忽略動態單位、交戰、排隊和未來建築。未檢查 GCL、通行權與防線。'
    ]}
}
if(require.main===module){
  if(process.argv.includes('--live'))live().then(x=>console.log(JSON.stringify(solve(x)))).catch(e=>{console.error(e);process.exitCode=1})
  else{
    const saved=require('./route-results.json')
    assert.deepEqual(solve(saved.snapshot),saved)
    console.log(saved.remote,saved.candidate,saved.local)
  }
}
module.exports={solve,live}
