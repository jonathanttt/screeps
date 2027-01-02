'use strict'
// Private per-match bootstrap. No changes to the installed engine/driver.
// Start the first account alone to populate the driver's shared map cache.
const assert=require('node:assert/strict')
function fastRunner(driver,width){
 // Keep the same per-user CPU limit. Allow for stalls of the Windows host.
 driver.config.mainLoopResetInterval=60000
 driver.startLoop=function(name,fn){
   assert.equal(name,'runner')
   if(process.env.LEAGUE_FROZEN_CODE==='1')require('./frozen.cjs').enable()
   const fail=e=>{console.error(e);process.exit(1)}
   function again(){Promise.resolve(fn()).then(()=>setImmediate(again),fail)}
   Promise.resolve(fn()).then(()=>{for(let n=0;n<width;n++)again()},fail)
 }
}
const wire='TRIAD_READ_ONLY_v1'
function project(list){
 return list.map(o=>{
   const {_id,type,room,x,y,user,store,name,spawning,level,progress,progressTotal,reservation,energy,hits,structureType}=o
   return {_id,type,room,x,y,user,store,name,spawning,level,progress,progressTotal,reservation,energy,hits,structureType,ageTime:o.ageTime,safeMode:o.safeMode,
      body:o.body?.map(b=>({type:b.type}))}
 })
}
function install(db,storage){
 const create=storage.getDb.bind(storage)
 let instance
 storage.getDb=()=>{instance=create();return instance}
 const get=db.dbEnvHget
 db.dbEnvHget=function(name,field,cb){
   if(name==='TRIAD_BOUNDARY_v1'){
     assert(['boundary-0.json','boundary-1.json'].includes(field))
     const fs=require('node:fs'),path=require('node:path')
     const dest=path.join(path.dirname(process.env.DB_PATH),field)
     fs.writeFileSync(dest+'.tmp',instance.serialize())
     fs.renameSync(dest+'.tmp',dest)
     return cb(null,field)
   }
   if(name!==wire)return get.apply(this,arguments)
   const [key,rooms]=JSON.parse(field)
   db.dbRequest('rooms.objects','find',[{}],(err,rows)=>{
     if(err)return cb(err)
     const logs=[]
     for(const r of rooms)get(key,r,(err,data)=>{if(err)throw Error(err);logs.push(data||null)})
     cb(null,[project(rows),logs])
   })
 }
}
async function snapshot(store,rooms,check){
 const {db,env}=store
 const payload=await env.hget(wire,JSON.stringify([env.keys.ROOM_EVENT_LOG,rooms]))
 if(check){
   const objects=await db['rooms.objects'].find({})
   const logs=await Promise.all(rooms.map(r=>env.hget(env.keys.ROOM_EVENT_LOG,r)))
   assert.deepEqual(payload,JSON.parse(JSON.stringify([project(objects),logs])))
 }
 return payload
}
function accelerated(server,start,width){
 const path=require('node:path')
 const runner=require.resolve('@screeps/driver'),storage=require.resolve('@screeps/storage/lib/db')
 server.startProcess=(name,library,env)=>{
   const opts={...env,LEAGUE_FROZEN_CODE:server.leagueCache?'1':'0',LEAGUE_CACHE_LOG:server.leagueCacheLog||'',RUNNER_THREADS:'1',MODFILE:server.opts.modfile,STORAGE_HOST:'127.0.0.1'}
   if(name==='engine_runner'||name==='storage'){
     const filename=path.join(server.opts.path,name+'.cjs')
     const q=JSON.stringify
     const setup=name==='storage'?'install(require('+q(storage)+'),require('+q(require.resolve('@screeps/common'))+').configManager.config.storage)':'fastRunner(require('+q(runner)+'),'+width+')'
     const init=name==='storage'?'require('+q(require.resolve('@screeps/storage'))+');':''
     require('node:fs').writeFileSync(filename,init+'require('+q(__filename)+').'+setup+';require('+q(library)+')')
     library=filename
   }
   if(name==='engine_processor'&&process.env.TRI_TIMER!=='1'){
     // Refill a free queue consumer on the next event-loop turn. Engine
     // logic, order of stages and the tick barrier are left intact.
     const fs=require('node:fs'),orig=fs.readFileSync(library,'utf8')
     assert.equal(orig.split('setTimeout(loop, 0)').length,2)
     const file=path.join(server.opts.path,'queue.cjs')
     fs.writeFileSync(file,"const local=require('node:module').createRequire("+JSON.stringify(library)+");\n"+
       "(function(require){\n"+orig.replace(/^#!.*$/m,'').replace('setTimeout(loop, 0)','setImmediate(loop)')+"\n})(local)")
     library=file
   }
   const task=start(name,library,opts)
   if(name==='engine_processor'&&width>1)return Promise.all([task,start('engine_processor2',library,opts)])
   return task
 }
}
module.exports={fastRunner,accelerated,install,snapshot}
