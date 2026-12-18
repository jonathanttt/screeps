'use strict'
// W2N2 is west of W1N2. A terrain string uses the engine's row-major
// encoding: 0 plain, 1 wall, 2 swamp. No objects or base are pre-placed.
const area = 2500
const dirs = [-51,-50,-49,-1,1,49,50,51]
const pos = i => [i%50,Math.floor(i%area/50)]
const range = (a,b) => Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))

function random(seed) {
  let state = 2166136261
  for (const c of String(seed)) state = Math.imul(state ^ c.charCodeAt(0),16777619)
  return function pick(n) {
    state = state + 0x6D2B79F5 | 0
    let z = Math.imul(state ^ state>>>15,state|1)
    z ^= z+Math.imul(z ^ z>>>7,z|61)
    return Math.floor(((z ^ z>>>14)>>>0)/4294967296*n)
  }
}
function field(pick) {
  // Three scales of smooth value noise give large ridges irregular edges.
  const seed = pick(4294967296)
  function value(x,y) {
    let z = seed ^ Math.imul(x,0x1f123bb5) ^ Math.imul(y,0x54c315d1)
    z = Math.imul(z ^ z>>>16,0x7feb352d)
    z = Math.imul(z ^ z>>>15,0x846ca68b)
    return ((z ^ z>>>16)>>>0)/4294967296
  }
  const mix = (a,b,t) => a+(b-a)*t*t*(3-2*t)
  function octave(x,y) {
    const i = Math.floor(x), j = Math.floor(y)
    return mix(mix(value(i,j),value(i+1,j),x-i),
               mix(value(i,j+1),value(i+1,j+1),x-i),y-j)
  }
  return (x,y) => octave(x/6,y/5)+0.55*octave(x/3+20,y/2.7)+0.24*octave(x/1.4,y/1.5+50)
}
function around(map,i,r) {
  let open = 0, plain = 0
  for (let a=-r;a<=r;a++) for (let b=-r;b<=r;b++) {
    if (!a && !b) continue
    const v = map[i+a*50+b]
    if (v!==1) open++
    if (v===0) plain++
  }
  return {open,plain}
}
function makeRoom(pick,j,exits) {
  const approach = j ? 1 : 48
  const interior = []
  const map = new Uint8Array(area).fill(1)
  const rock = field(pick), moisture = field(pick)
  for (let y=1;y<=48;y++) for (let x=1;x<=48;x++) {
    const i = x+50*y
    map[i] = 0
    if (Math.abs(x-approach)<2 && exits.some(e=>Math.abs(y-e)<=1)) continue
    interior.push({i,h:rock(x,y),w:moisture(x,y)})
  }
  interior.sort((a,b)=>b.h-a.h || a.i-b.i)
  for (const p of interior.splice(0,410+pick(141))) map[p.i] = 1
  // Flood before opening the border. No routes may rely on walking along
  // an exit tile as the engine would teleport the creep to the other room.
  const first = approach + exits[0]*50
  const queue = [first], seen = new Uint8Array(area)
  seen[first] = 1
  for (let p=0;p<queue.length;p++) for (const d of dirs) {
    const k = queue[p]+d
    if (map[k]===0 && !seen[k]) { seen[k]=1; queue.push(k) }
  }
  if (queue.length<1680 || exits.some(e=>!seen[approach+50*e])) return null
  for (const p of interior) if (!seen[p.i]) map[p.i]=1
  const wet = interior.filter(p=>seen[p.i]).sort((a,b)=>b.w-a.w || a.i-b.i)
  for (const p of wet.slice(0,180+pick(141))) map[p.i]=2
  for (const e of exits) map[e*50+(j?0:49)]=0
  // Sample exposed wall faces, not a preset corridor or a cheap transport
  // distance. Leave room for multiple seats and replacements at each site.
  const faces=[]
  for (let y=4;y<=45;y++) for(let x=4;x<=45;x++) {
    const i=x+50*y
    if (map[i]!==1) continue
    const a=around(map,i,1), b=around(map,i,2)
    if (a.open>=5 && a.plain>=4 && b.open>=15) faces.push([x,y])
  }
  const controls=faces.filter(([x,y])=>{
    const a=around(map,x+50*y,3)
    return a.open>=32 && a.plain>=24
  })
  if (!controls.length) return null
  const controller=controls[pick(controls.length)]
  const choices=faces.filter(p=>range(p,controller)>=10)
  if (!choices.length) return null
  const a=choices[pick(choices.length)], others=choices.filter(p=>range(p,a)>=12)
  if (!others.length) return null
  return {terrain:map.join(''),coords:[a,others[pick(others.length)]],controller}
}
function generate(seed=1) {
  const pick = random(seed), exits=[]
  const groups=1+pick(2)
  for(let i=0;i<groups;i++) {
    const width=4+pick(4)
    const start=groups===1 ? 4+pick(43-width) : i*23+3+pick(18-width)
    for (let y=start;y<start+width;y++) exits.push(y)
  }
  const world={seed,terrain:[],coords:[],controllers:[],exits}
  for(let j=0;j<2;j++) {
    let room
    for(let attempt=0;attempt<128 && !room;attempt++) room=makeRoom(pick,j,exits)
    if (!room) throw Error('Could not construct a connected room')
    world.terrain.push(room.terrain)
    world.coords.push(room.coords)
    world.controllers.push(room.controller)
  }
  return world
}

// Reverse Dijkstra from every usable interaction tile. Costs are small
// integers, so a bucket queue suffices. One search scores every possible base.
function distances(map,exits,j,goal,radius) {
  const dist=new Int32Array(area*2).fill(1e8)
  const next=new Int32Array(area*2).fill(-1)
  const gate=new Int8Array(area*2)
  const q=[[]]
  for(let x=-radius;x<=radius;x++) for(let y=-radius;y<=radius;y++) {
    const i=j*area+goal[0]+x+50*(goal[1]+y)
    if (map[i]===1) continue
    q[0].push(i); dist[i]=0
  }
  function relax(i,k,cost,exit=0) {
    if (map[k]===1 || cost>=dist[k]) return
    dist[k]=cost; next[k]=i; gate[k]=exit
    if (!q[cost]) q[cost]=[]
    q[cost].push(k)
  }
  for(let v=0;v<q.length;v++) {
    if (!q[v]) continue
    for(const i of q[v]) {
      if (dist[i]!==v) continue
      const cost=v+(map[i]===2?5:1)
      for(const d of dirs) relax(i,i+d,cost)
      // Landing on (49,y) transports us to (0,y) without a third step.
      // Only allow west-to-east crossings for goals in the eastern room.
      if (i>=area && i%50===1) {
        const y=Math.floor((i-area)/50)
        for (const e of exits) if (Math.abs(y-e)<=1)
          for(let dy=-1;dy<=1;dy++) relax(i,48+50*(e+dy),cost+1,e)
      }
    }
  }
  function route(i) {
    const points=[]
    while (i!==-1) {
      points.push([i>=area?1:0,...pos(i)])
      if (gate[i]) points.push([0,49,gate[i]],[1,0,gate[i]])
      i=next[i]
    }
    return points
  }
  return {dist,route}
}
function analyze(world) {
  const map=Uint8Array.from(world.terrain.join(''),Number)
  for(const y of world.exits) map[49+50*y]=map[area+50*y]=1
  const targets=world.coords.flat().concat([world.controllers[0]])
  const fields=targets.map((p,k)=>distances(map,world.exits,k===2||k===3?1:0,p,k===4?3:1))
  const candidates=[], rush=[]
  for(let y=4;y<=45;y++) for(let x=4;x<=45;x++) {
    const i=x+50*y
    if (map[i]!==0 || range(world.controllers[0],[x,y])<5) continue
    const near=Math.min(...world.coords[0].map(p=>range(p,[x,y])))
    // The rush base can approach the source, never occupy a mining tile.
    if (near<2) continue
    const a=around(map,i,1), b=around(map,i,2)
    // With at least seven open neighbours, the ring remains connected
    // when the spawn occupies this tile, so placement cannot sever a route.
    if (a.open<7 || a.plain<6 || b.open<19) continue
    const costs=fields.map(f=>f.dist[i])
    if (Math.max(...costs)>=1e8) continue
    const crowd=(8-a.plain)*0.6+(24-b.open)*0.5+(24-b.plain)*0.1
    const candidate={i,costs,crowd,center:(x-25)**2+(y-25)**2}
    rush.push(candidate)
    if (near>=5) candidates.push(candidate)
  }
  if (!candidates.length) throw Error('No legal spawn candidates')
  return {fields,candidates,rush}
}
const cached=new WeakMap()
function plan(world,mode='local') {
  if (!['center','local','trade','upgrade','rush'].includes(mode)) throw Error('Unknown placement mode: '+mode)
  if (!cached.has(world)) cached.set(world,analyze(world))
  const {fields,candidates:regular,rush}=cached.get(world)
  const candidates=mode==='rush' ? rush : regular
  let best,score=Infinity
  for (const c of candidates) {
    const [a,b,e,f,u]=c.costs
    const local=a+b+0.65*Math.max(a,b)
    let value=local+0.8*u+c.crowd
    if (mode==='center') value=c.center*1000+value
    if (mode==='trade') value=0.85*local+0.75*(e+f)+0.35*Math.max(e,f)+0.7*u+c.crowd
    if (mode==='upgrade') value=0.65*local+3*u+c.crowd
    // Prioritize the shortest bootstrap trip, then the rest of the economy.
    if (mode==='rush') value=1000*Math.min(a,b)+Math.max(a,b)+0.8*u+0.25*(e+f)+c.crowd
    if (value<score) { score=value; best=c }
  }
  const routes=fields.map(f=>f.route(best.i))
  const steps=routes.map((r,k)=>r.length-(k===2||k===3?2:1))
  return {spawn:pos(best.i),routes,steps,costs:best.costs.slice(),
    score:Math.round(score*100)/100,candidateCount:candidates.length}
}
module.exports={generate,plan}
