'use strict'
// Standalone official-driver regression test. No external player is loaded.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {ScreepsServer,TerrainMatrix}=require('screeps-server-mockup')
const {arena}=require('../four/map.cjs'),{rim,pad,inspect}=require('./rim.cjs')
const world=arena(654740313)
async function attempt(port,fill){
  assert(process.execArgv.includes('--no-node-snapshot'))
  assert(Number.isInteger(port)&&port>=39000&&port<=41000)
  const root=path.join(__dirname,'scratch')
  fs.mkdirSync(root,{recursive:true})
  const work=fs.mkdtempSync(path.join(root,'terrain-'))
  process.env.STORAGE_HOST='127.0.0.1'
  const server=new ScreepsServer({port,path:work,logdir:path.join(work,'logs'),modfile:path.join(work,'mods.json')})
  require('../../../economy/tri/engine.cjs').accelerated(server,server.startProcess.bind(server),1)
  const w=server.world
  try{
    await w.reset()
    const {env}=server.common.storage
    await env.del(env.keys.ACTIVE_ROOMS)
    for(const [j,room] of world.rooms.entries()){
      await w.addRoom(room)
      const t=new TerrainMatrix()
      for(let k=0;k<2500;k++)if(world.terrain[j][k]!=='0')t.set(k%50,Math.floor(k/50),world.terrain[j][k]==='1'?'wall':'swamp')
      await w.setTerrain(room,t)
      await w.addRoomObject(room,'controller',...world.controllers[j],{level:0})
    }
    if(fill)await pad(w,world)
    const missing=await inspect(w,world)
    // A fictitious origin on the first row of tiles outside the arena
    // asks PathFinder to resolve that tile without exposing a playable exit.
    const main="module.exports.loop=()=>{Memory.absent="+JSON.stringify(rim(world))+".filter(r=>{try{PathFinder.search(new RoomPosition(24,24,r),new RoomPosition(23,24,r),{maxRooms:1});return false}catch(e){if(!String(e).includes('Could not load terrain data'))throw e;return true}})}"
    const bot=await w.addBot({username:'Check',room:world.rooms[world.homes[0]],x:world.spawns[0][0],y:world.spawns[0][1],modules:{main},cpu:300})
    await server.start()
    await server.tick()
    const {absent}=JSON.parse(await env.get(env.keys.MEMORY+bot.id))
    assert.deepEqual(absent,missing)
    assert.equal(absent.length,fill?0:12)
    console.log(JSON.stringify({fill,missing,playable:16}))
  }finally{server.stop()}
}
if(require.main===module)attempt(+process.argv[2],process.argv[3]==='fill').then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
