'use strict'
// The mock world implicitly supplies only the +x/+y neighbors. PathFinder
// may consult an unloaded room before calling the entrant's roomCallback.
const assert=require('node:assert/strict')
function rim(world){
  const outside=new Set()
  for(const name of world.rooms){
    const [,x,y]=/^W([1-4])N([1-4])$/.exec(name)
    for(let i=+x-1;i<=+x+1;i++)for(let j=+y-1;j<=+y+1;j++){
      const key='W'+i+'N'+j
      if(!world.rooms.includes(key))outside.add(key)
    }
  }
  assert.equal(world.rooms.length,16)
  assert.equal(outside.size,20)
  return [...outside].sort()
}
async function pad(w,world){
  const {TerrainMatrix}=require('screeps-server-mockup')
  const tile=new TerrainMatrix()
  for(let i=0;i<2500;i++)tile.set(i%50,Math.floor(i/50),'wall')
  assert.equal(tile.serialize(),'1'.repeat(2500))
  for(const key of rim(world))await w.setTerrain(key,tile)
}
// Validate the exact terrain bytes consumed by the native driver.
async function inspect(w,world){
  const {db,env}=w.server.common.storage
  const raw=await env.get(env.keys.TERRAIN_DATA)
  const actual=new Map(JSON.parse(require('node:zlib').inflateSync(Buffer.from(raw,'base64'))).map(r=>[r.room,r.terrain]))
  const playable=(await db.rooms.find()).map(o=>o._id).sort()
  assert.deepEqual(playable,world.rooms.slice().sort())
  world.rooms.forEach((key,i)=>assert.equal(actual.get(key),world.terrain[i]))
  const outside=rim(world)
  for(const k of outside)if(actual.has(k))assert.equal(actual.get(k),'1'.repeat(2500))
  return outside.filter(k=>!actual.has(k))
}
async function complete(w,world,j){
  if(j!==world.rooms.length-1)return
  await pad(w,world)
  assert.deepEqual(await inspect(w,world),[])
}
module.exports={rim,pad,inspect,complete}
