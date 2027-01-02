'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {resume}=require('./convert-world.cjs'),{patch}=require('./convert-build.cjs')
const {hash}=require('./fork-collect.cjs'),{meter}=require('./fork-run.cjs')
const {root,tally}=require('./conversion.cjs')
const defaultHorizon=1500
const file=(index,tick,arm)=>path.join(root,'seat'+index,tick+'-'+arm+'.json')
async function run(index,slot,arm,port){
  const escort=require('./escort.cjs')
  const trackGuards=escort.arms.includes(arm)?escort.monitor():null
  assert(trackGuards||['Base','Repeat','Drain','Spend','Dock','Return','Flow','Sweep','Gate','Bend','Space','Clear','ClearLong','Stand','Again','Contest','Observe','Recon','OneOrder'].includes(arm))
  const horizon=['Gate','Bend','Space','Clear'].includes(arm)?500:['Recon','Observe','OneOrder'].includes(arm)?750:defaultHorizon
  const dest=file(index,slot,arm)
  if(fs.existsSync(dest))return
  const result=await resume({tag:'seat'+index,slot,port,horizon},async({startMatch,read,C,record,db,user,meta,rooms,players,owner,world})=>{
    const {seat,digest,seed,engine}=meta,id=players[seat].room
    const modules=trackGuards?escort.apply(patch(record.modules,'ClearLong'),arm):patch(record.modules,arm)
    await db['users.code'].update({user},{$set:{modules}})
    const result={index,slot,arm,seat,seed,engine,digest,horizon,home:rooms[id],code:require('../four/map.cjs').hash(modules),frames:[],sample:[]}
    const sortie=slot===10000||slot===12000&&['ClearLong','Again','Stand','Contest'].includes(arm)?require('./sortie-watch.cjs').observe():null
    const landing=require('./landing.cjs').tracker()
    const edgeWatch={seat,...require('./edge-watch.cjs').watch()}
    const state={league:players.map(()=>({}))}
    const measure=meter(rooms,players,owner,C)
    const track=tally(rooms[id],world.coords[id],world.controllers[id],seat,row=>result.sample.push(JSON.parse(JSON.stringify(row))))
    await startMatch()
    for(let t=0;t<=horizon;t++){
      const {all,logs,mem}=await read(t)
      const f=measure(t,all,logs,mem,seat)
      if(trackGuards)result.guards=trackGuards(t,all,logs,mem,seat,owner,C)
      if(sortie)result.sortie=sortie(t,mem,seat,all,logs,owner,C)
      if(t){
        const ctx={tick:t,gameTime:slot+t,edgeWatch,all,logs,mem,owner,C,result:{players,rooms},switchI:state}
        track(ctx);landing(ctx)
      }
      if(!t)result.initial=hash(JSON.stringify([f.stats,all.filter(c=>c.type==='creep').map(c=>
        [owner(c),c.name,c.room,c.x,c.y,c.hits,c.store?.energy||0,c.ageTime,!!c.spawning]).sort()]))
      if(t%50===0){
        const a=mem[seat].conversion
        result.frames.push({t,stats:f.stats,traffic:state.league[seat].landing,sweeps:mem[seat].sweepChanges||0,boosts:a?.boosts||0,offers:a?.offers||0,changes:mem[seat].dockFlow?.changed||0,orphan:mem[seat].dockFlow?.orphan||0})
        if(t===horizon){
          if(mem[seat].gateProbe)result.gate=mem[seat].gateProbe
          if(mem[seat].rivalIntel)result.intel=mem[seat].rivalIntel
          result.orders=f.orders
          result.intentClock=slot+t
          result.edge=edgeWatch.report()
          assert.equal(result.edge.observed,state.league[seat].landing.bounces)
        }
        if(t%500===0)console.log(index,slot,arm,t,f.stats[seat].upgrades,a?.boosts||0)
      }
    }
    assert.equal(result.sample.length,horizon/250)
    return result
  })
  fs.writeFileSync(dest+'.tmp',JSON.stringify(result)+'\n',{flag:'wx'})
  fs.renameSync(dest+'.tmp',dest)
}
if(require.main===module)run(+process.argv[2],+process.argv[3],process.argv[4],+process.argv[5])
  .then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
module.exports={file,run,horizon:defaultHorizon}
