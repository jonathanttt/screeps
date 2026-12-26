'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {runInNewContext}=require('node:vm')
const {prepare}=require('./grid.cjs')
const {ids,parse}=require('./cases.cjs')
const range=([x,y],[a,b])=>Math.max(Math.abs(x-a),Math.abs(y-b))
const xy=p=>[p.x,p.y]
const ix=([x,y])=>x+50*y

function room(w,j){
  const map=w.terrain[j].split('')
  assert.match(w.terrain[j],/^[012]{2500}$/)
  assert.equal(w.coords[j].length,2)
  for(const pos of [...w.coords[j],w.controllers[j]])assert.equal(map[ix(pos)],'1')
  // Seal the rim before flood filling. An isolated exit pocket cannot
  // borrow a path through a neighbouring room, even after spawn placement.
  for(let n=0;n<50;n++){
    for(const [k,open] of [[50*n,j%3>0],[50*n+49,j%3<2],[n,j>=3],[2450+n,j<6]]){
      assert.equal(map[k],open&&w.exits.includes(n)?'0':'1')
      map[k]='1'
    }
  }
  if(j===0||j===8){
    const spawn=ix(w.spawns[j===0?0:1])
    assert.equal(map[spawn],'0')
    map[spawn]='1'
  }
  const q=[map.findIndex(v=>v!=='1')]
  assert(q[0]>0)
  map[q[0]]='1'
  for(const i of q)for(const d of [-51,-50,-49,-1,1,49,50,51]){
    if(map[i+d]==='1')continue
    map[i+d]='1'
    q.push(i+d)
  }
  assert(map.every(v=>v==='1'),'unreachable tile in '+w.rooms[j])
}

function routes(w,p){
  const ids=p.routeRooms.map(name=>w.rooms.indexOf(name))
  assert.deepEqual(p.terrain,ids.map(i=>w.terrain[i]))
  assert.deepEqual(p.coords,ids.map(i=>w.coords[i]))
  assert.deepEqual(p.controllers,ids.map(i=>w.controllers[i]))
  assert.equal(p.routes.length,5)
  for(const [i,path] of p.routes.entries()){
    const target=i===2||i===3?1:0
    const goal=i===4?p.controllers[0]:p.coords[target][i%2]
    assert.deepEqual(path[0],[0,...p.spawn])
    assert.equal(path.at(-1)[0],target)
    assert(range(path.at(-1).slice(1),goal)<=(i===4?3:1))
    let cost=0
    const gates=[]
    for(let k=1;k<path.length;k++){
      const [j,x,y]=path[k],[r,a,b]=path[k-1],tile=p.terrain[j][ix([x,y])]
      assert(tile==='0'||tile==='2')
      if(j===r){
        assert.equal(range([x,y],[a,b]),1)
        cost+=tile==='2'?5:1
      }else{
        const dx=ids[j]%3-ids[r]%3,dy=Math.floor(ids[j]/3)-Math.floor(ids[r]/3)
        assert.equal(Math.abs(dx)+Math.abs(dy),1)
        assert.deepEqual([a-x,b-y],[dx*49,dy*49])
        gates.push([p.routeRooms[r],a,b,p.routeRooms[j],x,y])
      }
    }
    assert.equal(gates.length,target*(p.target===4?2:1))
    assert.deepEqual(gates,p.fieldGates[i])
    assert.equal(cost,p.costs[i])
    assert.equal(path.length-1-gates.length,p.steps[i])
  }
}

// Inspect actual strategy constants at module initialization without
// executing a game tick or writing extra exports into the deployed AI.
function positions(mods,w,used){
  class RoomPosition{constructor(x,y,roomName){Object.assign(this,{x,y,roomName})}}
  const cache={}
  function load(name){
    if(cache[name])return cache[name]
    const module={exports:{}}
    const expose=name==='adaptive'?'\nmodule.exports={fields,seats,bays,roster,ctrl}':''
    runInNewContext(mods[name]+expose,{module,exports:module.exports,require:load,RoomPosition,
      RESOURCE_ENERGY:'energy',WORK:'work',CARRY:'carry',MOVE:'move'},{filename:name+'.js'})
    return cache[name]=module.exports
  }
  const {fields,seats,bays,roster,ctrl}=load('adaptive')
  function reserve(p){
    const key=p.roomName+'/'+ix(xy(p))
    assert(!used.has(key),'overlapping posts at '+key)
    assert.match(w.terrain[w.rooms.indexOf(p.roomName)][ix(xy(p))],/^[02]$/)
    used.add(key)
  }
  assert.equal(fields.length,4)
  for(const f of fields){
    reserve(f.bay)
    for(const job of roster.filter(o=>o.role==='m'&&o.field===f.i)){
      const post=f.posts[job.slot]
      reserve(post)
      assert.equal(range(xy(post),xy(f.pos)),1)
      assert.equal(range(xy(post),xy(f.bay)),1)
    }
  }
  for(const bay of bays)reserve(bay)
  for(const job of roster.filter(o=>o.role==='w'||o.role==='u')){
    const {p,bay}=seats[job.slot]
    reserve(p)
    assert(range(xy(p),xy(ctrl))<=3)
    assert.equal(range(xy(p),xy(bays[bay])),1)
  }
}

assert.equal(new Set(ids).size,7)
for(const id of ids)test('V9 grid, routes and shared AI posts for '+id,()=>{
  const {seed,mode}=parse(id)
  const {world:w,players,modules}=prepare(seed,mode)
  assert.equal(new Set(w.rooms).size,9)
  assert.equal(w.terrain[8],[...w.terrain[0]].reverse().join(''))
  for(let j=0;j<9;j++)room(w,j)
  const [{plan:a,...west},{plan:b,...east}]=modules
  assert.deepEqual(west,east)
  assert.notEqual(a,b)
  const used=new Set()
  for(const [i,p] of players.entries()){
    assert.equal(modules[i].plan,'module.exports='+JSON.stringify(p))
    assert.deepEqual(p.spawn,w.spawns[i])
    assert.deepEqual(p.rooms,[w.rooms[i*8],w.rooms[p.target]])
    assert.equal(p.target,p.mode==='open'?p.options[0].room:4)
    used.add(p.rooms[0]+'/'+ix(p.spawn))
    routes(w,p)
    positions(modules[i],w,used)
  }
})
