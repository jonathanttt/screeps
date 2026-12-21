'use strict'
// Single-room adapter. Only persistence is replaced. Keep processor.js through
// processRoom, skip the DB/queue boot loop and discard external history writes.
const fs = require('node:fs'), assert = require('node:assert/strict')
const {createRequire} = require('node:module')
const file = require.resolve('@screeps/engine/src/processor.js')
const local = createRequire(file)
const C = require('@screeps/common/lib/constants')
const pf = require('@screeps/driver/lib/path-finder')
const native = require('@screeps/driver/native/build/Release/native')
const pathFinder = pf.create(native)
const ROOM = 'E1N1'
const source = fs.readFileSync(file,'utf8')
const cut = source.indexOf('function saveRoomHistory(')
assert.equal(local('../package.json').version,'4.4.3')
assert(cut>0 && cut<source.indexOf("driver.connect('processor')"))
const noop=()=>{}
const merge=(to,from)=>{
  for(const [key,v] of Object.entries(from)){
    if(v && typeof v==='object' && !Array.isArray(v)) to[key]=merge(to[key]||{},v)
    else to[key]=v
  }
  return to
}
let batch
function bulk(){
  return {update:merge,remove:noop,insert:noop,inc:noop,execute:noop}
}
module.exports={
  constants:C,pathFinder,config:{emit:noop},
  bulkObjectsWrite:()=>({...bulk(),insert:o=>batch.inserted.push(o),remove:id=>batch.removed.add(id)}),
  bulkFlagsWrite:bulk,bulkUsersWrite:bulk,bulkUsersPowerCreeps:bulk,
  getRoomStatsUpdater:()=>({inc:noop}),saveRoomEventLog:(id,e)=>batch.log=e,
  roomsStatsSave:noop,mapViewSave:noop,activateRoom:noop,saveRoomInfo:noop,addRoomToUser:noop,
  sendNotification:noop
}
process.env.DRIVER_MODULE=__filename
const run = Function('require',source.slice(source.indexOf('var q ='),cut)+
  '\nfunction saveRoomHistory(){}\nreturn processRoom')(local)
module.exports.init=terrain=>pf.init(native,[{room:ROOM,terrain}])
module.exports.tick = async function tick(objects,orders,terrain,time){
  batch={removed:new Set(),inserted:[],log:[]}
  await run(ROOM,{intents:{users:{'10':{objects:orders}}},roomObjects:objects,
    users:{'10':{_id:'10',rooms:[ROOM]},'2':{_id:'2'}},roomTerrain:[{terrain}],
    gameTime:time,roomInfo:{active:true},flags:[]})
  for(const id of batch.removed)delete objects[id]
  // Generated drops and tombstones do not take part in this combat-only trial.
  // Do not carry an intent or a previous damage queue into the next room tick.
  for(const obj of Object.values(objects)){
    for(const k in obj)if(k.startsWith('_')&&k!=='_id')delete obj[k]
    if(obj.body) for(const b of obj.body)delete b._oldHits
  }
  return batch
}
module.exports.ROOM = ROOM

