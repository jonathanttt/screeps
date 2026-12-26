'use strict'
const assert=require('node:assert/strict')
const {generate,plan}=require('../../../v8/world.cjs')
const P=require('../../p/match.cjs'), {hash}=P
const rooms=Array.from({length:16},(_,i)=>'W'+(4-i%4)+'N'+(4-(i>>2)))
const seats=[0,1,2,3]
const adjacent=i=>[i>3?i-4:-1,i%4<3?i+1:-1,i<12?i+4:-1,i%4?i-1:-1]
const tile=([x,y])=>50*y+x
const edge=(side,p,d=0)=>[50*d+p,50*p+49-d,2450-50*d+p,50*p+d][side]
const steps=[-51,-50,-49,-1,1,49,50,51]
const inside=k=>k>=51&&k<=2448&&k%50!==0&&k%50!==49

// One address looks like a keeper room to an AI that classifies by name.
// Always seat a player there, so none of the twelve expansion rooms is skipped.
// The fixture gives all 16 rooms ordinary controllers and two sources.
const layouts=[
  [0,2,5,7],   // two busy intersections
  [0,2,8,10],  // four one-room gaps
  [0,5,7,13],  // branching front
  [0,5,10,15], // diagonal chain
  [0,2,5,10],  // mixed distances
  [0,5,10,13]
]
const fronts=(a,b)=>adjacent(a).filter(i=>i>=0&&adjacent(b).includes(i)).length
// Reduced Latin squares. Assign each policy to each seat once and spread
// shared adjacent neutral rooms across pairs as evenly as the layout permits.
function draw(homes,n){
  const options=[
    ['0123','1032','2301','3210'],
    ['0123','1032','2310','3201'],
    ['0123','1230','2301','3012'],
    ['0123','1302','2031','3210']
  ].map(square=>square.map(row=>[...row].map(Number)))
  function cost(rows){
    let sum=0
    for(const a of seats)for(const b of seats)if(a<b){
      const shared=rows.reduce((s,r)=>s+fronts(homes[r[a]],homes[r[b]]),0)
      sum+=shared**2
    }
    return sum
  }
  const min=Math.min(...options.map(cost))
  const best=options.filter(s=>cost(s)===min)
  // Randomize which version pair inherits a repeated opponent.
  const order=[0,1,2,3]
  for(let i=3;i>0;i--){const j=n%(i+1);n=Math.floor(n/(i+1));[order[i],order[j]]=[order[j],order[i]]}
  return best[n%best.length].map(r=>order.map(i=>r[i]))
}

// Connect new doorways to V8's existing connected interior. Never walk
// along the border during a flood; entering a border tile changes rooms.
function carve(model,j,gates){
  const t=[...model.terrain[j]],locked=new Set([...model.coords[j],model.controllers[j]].map(tile))
  for(const side of seats)for(let p=0;p<50;p++)t[edge(side,p)]='1'
  for(const side of seats)for(const p of gates){
    const start=edge(side,p,1),queue=[start],prev=new Map([[start,-1]])
    for(let i=0;i<queue.length;i++){
      let k=queue[i]
      if(t[k]!=='1'){
        while(k!==-1){t[k]='0';k=prev.get(k)}
        break
      }
      for(const d of steps){
        const a=k+d
        if(inside(a)&&!locked.has(a)&&!prev.has(a)){prev.set(a,k);queue.push(a)}
      }
    }
  }
  return t
}
function arena(seed){
  assert(Number.isSafeInteger(seed)&&seed>0)
  const salt=parseInt(hash(['four',seed]).slice(0,8),16)
  const homes=layouts[salt%layouts.length].map(i=>salt&256?(i%4)*4+(i>>2):i)
  const gates=[],width=3+(salt>>>9)%5,start=5+(salt>>>12)%12
  for(let p=start;p<start+width;p++)gates.push(p,49-p)
  const home=generate(seed+'-home'),spawn=plan(home,'local').spawn
  const homeTiles=carve(home,0,gates)
  const world={seed,homes,rooms:rooms.slice(),terrain:[],controllers:[],coords:[],spawns:homes.map(()=>spawn.slice())}
  let pair,index=0
  for(const i of rooms.keys()){
    const local=homes.includes(i)
    if(!local&&index%2===0)pair=generate(seed+'-neutral-'+index)
    const model=local?home:pair,j=local?0:index++%2
    const t=local?homeTiles.slice():carve(model,j,gates)
    for(const side of seats)if(adjacent(i)[side]>=0)for(const p of gates)t[edge(side,p)]='0'
    world.terrain.push(t.join(''))
    world.controllers.push(model.controllers[j].slice())
    world.coords.push(model.coords[j].map(p=>p.slice()))
  }
  validate(world)
  return world
}
function validate(w){
  assert.deepEqual(w.rooms,rooms)
  assert.equal(w.homes.length,4)
  assert.equal(new Set(w.homes).size,4)
  assert(w.homes.includes(0))
  assert.equal(w.spawns.length,4)
  let exits=0
  for(const i of rooms.keys()){
    const t=w.terrain[i],seat=w.homes.indexOf(i)
    assert(/^[012]{2500}$/.test(t))
    assert.equal(w.coords[i].length,2)
    const sites=[...w.coords[i],w.controllers[i]].map(tile)
    assert.equal(new Set(sites).size,3)
    assert(sites.every(k=>inside(k)&&t[k]==='1'))
    const spawn=seat<0?-1:tile(w.spawns[seat])
    if(seat>=0){
      assert(inside(spawn)&&t[spawn]==='0'&&spawn!==t.lastIndexOf('0',2448))
      assert(w.homes.some(h=>h!==i&&fronts(i,h)>0),'isolated home')
      assert(adjacent(i).every(a=>!w.homes.includes(a)))
      assert.deepEqual(w.spawns[seat],w.spawns[0])
      assert.deepEqual(w.coords[i],w.coords[0])
      assert.deepEqual(w.controllers[i],w.controllers[0])
      for(let y=1;y<=48;y++)assert.equal(t.slice(y*50+1,y*50+49),w.terrain[0].slice(y*50+1,y*50+49))
    }
    const start=sites[0]+steps.find(d=>t[sites[0]+d]!=='1'&&sites[0]+d!==spawn)
    assert(inside(start))
    const seen=new Uint8Array(2500),q=[start]
    seen[start]=1
    for(let n=0;n<q.length;n++)for(const d of steps){
      const k=q[n]+d
      if(inside(k)&&!seen[k]&&k!==spawn&&t[k]!=='1'){seen[k]=1;q.push(k)}
    }
    for(const k of [...sites,...(seat<0?[]:[spawn])])assert(steps.some(d=>seen[k+d]),'inaccessible site')
    for(let k=51;k<=2448;k++)if(inside(k)&&k!==spawn&&t[k]!=='1')assert(seen[k],'disconnected terrain')
    for(const [side,j] of adjacent(i).entries()){
      let count=0
      for(let p=0;p<50;p++){
        const v=t[edge(side,p)]
        assert.equal(v,j<0?'1':w.terrain[j][edge((side+2)%4,p)],'unpaired exit')
        if(v!=='1'){assert(seen[edge(side,p,1)],'unreachable exit');count++}
      }
      if(j>=0){assert(count>0,'missing exit');if(j>i)exits++}
    }
  }
  assert.equal(exits,24)
  return true
}

function normalize(m,home){
  assert(m.localSight&&!m.plan)
  for(const [k,s] of Object.entries(m)){
    assert.equal(typeof s,'string',k)
    assert(!/\b(?:West|East|North|South|V10)\b/.test(s),'seat-specific code in '+k)
    for(const r of s.match(/[WE]\d+[NS]\d+/g)||[])assert.equal(r,home,k+' leaked another room')
  }
  return hash(bind(m,home,'*'))
}
const bind=(m,from,to)=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,v.replaceAll(from,to)]))
function match(seed,rotation,versions){
  assert(seats.includes(rotation))
  assert(Array.isArray(versions)&&versions.length===4&&new Set(versions).size===4)
  assert(versions.every(v=>['A','B','C','D','E','O','P','V22','Counter+'].includes(v)))
  const world=arena(seed),layout=world.homes.slice(),roles=draw(layout,seed)[rotation]
  // Build the same blind packages as the three-player league. Only the
  // home binding changes. Nothing from the template map is sent to bots.
  const base=P.match(395811771,0,'P')
  const players=[],modules=[],normalized=[]
  for(const [index,v] of versions.entries()){
    const q=v==='O'?require('../../o/match.cjs').match(395811771,0,'O'):base
    const i=v==='Counter+'?q.players.findIndex(p=>p.version==='V18.C'):q.candidate
    const src=q.world.rooms[q.players[i].room],seat=roles[index],room=layout[seat]
    let m={...q.modules[i]}
    if(v==='V22')m=require('../../v22/bot.cjs').apply(m)
    if(['A','B','C','D','E'].includes(v))m=require('../challenger.cjs').apply(m,v==='E'?'B':v)
    if(v==='E')m=require('./tactics').apply(m)
    normalized[index]=normalize(m,src)
    modules[seat]=bind(m,src,rooms[room])
    assert.equal(normalize(modules[seat],rooms[room]),normalized[index])
    players[seat]={...structuredClone(q.players[i]),version:v,room,spawn:world.spawns[seat].slice(),
      hash:hash(modules[seat]),role:index===0?'challenger':v==='Counter+'?'counter':'opponent'}
  }
  assert.equal(new Set(normalized).size,4,'identical programs')
  const candidate=roles[0],league={versions:versions.slice(),roles,normalized,rotation,layout}
  return {world,players,modules,candidate,league,remoteHash:hash(modules[candidate]),pressure:false,sites:[]}
}
module.exports={match,arena,validate,hash}
