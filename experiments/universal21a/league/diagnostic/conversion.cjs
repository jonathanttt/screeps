'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const root=path.join(__dirname,'scratch','conversion')
const {hash}=require('./fork-collect.cjs')
const {region}=require('./home-meter.cjs')
const {build}=require('./pursuit.cjs')
const points=[3500,6000,8000,10000,12000]
function tally(home,mines,ctrl,seat,save){
  const bins=()=>({mine:0,ctrl:0,other:0})
  const count={stock:bins(),decay:bins(),peak:bins(),transfers:{},role:{},hitBy:{},ground:bins()}
  let previous=new Map()
  const add=(k,v)=>count[k]=(count[k]||0)+v
  const plus=(obj,key,n)=>obj[key]=(obj[key]||0)+n
  return ({tick,all,logs,owner,mem,C,result})=>{
    const fresh=new Map(),ground=bins()
    let cash=0
    for(const o of all){
      if(o.room===home&&o.type==='energy'&&o.energy>0){
        const key=region(o,mines,ctrl)
        ground[key]+=o.energy
        count.decay[key]+=Math.ceil(o.energy/C.ENERGY_DECAY)
      }
      const i=owner(o)
      if(o.type==='creep'){
        const role=mem[i]?.creeps?.[o.name]?.role||'other'
        fresh.set(o._id,{role,i,home:o.room===home,load:o.store?.energy||0})
        const p=previous.get(o._id)
        if(i!==seat)continue
        if(p&&p.home!==(o.room===home))add(p.home?'out':'in',o.store?.energy||0)
        if(o.room!==home||o.spawning)continue
        plus(count.role,role,1)
        if(role==='u'||role==='w'){
          // Bound on useful capacity. Projected replay objects omit individual part HP.
          const w=o.body.filter(b=>b.type===C.WORK&&b.hits!==0).length
          const at=Math.max(Math.abs(o.x-ctrl[0]),Math.abs(o.y-ctrl[1]))<=3
          add(at?(o.store.energy?'fed':'empty'):'travel',w)
        }
      }
      if(i===seat&&o.room===home)cash+=o.store?.energy||0
    }
    for(const k in ground){
      count.ground[k]=ground[k]
      count.peak[k]=Math.max(count.peak[k],ground[k])
      count.stock[k]+=ground[k]
    }
    for(const [idx,raw] of logs.entries()){
      if(!raw||raw==='[]')continue
      const here=result.rooms[idx]===home
      for(const {event,objectId,data} of JSON.parse(raw)){
        const c=previous.get(objectId),dest=previous.get(data?.targetId)
        if(event===C.EVENT_ATTACK&&dest?.i===seat&&c&&c.i!==seat)plus(count.hitBy,result.players[c.i].version,data.damage||0)
        if(!here||c?.i!==seat)continue
        if(event===C.EVENT_HARVEST)add('local',data.amount)
        if(event===C.EVENT_UPGRADE_CONTROLLER)add('upgrade',data.amount)
        if(event===C.EVENT_TRANSFER&&data.resourceType===C.RESOURCE_ENERGY)plus(count.transfers,c.role+'->'+(dest?.role||'structure'),data.amount)
      }
    }
    previous=fresh
    if(tick%250===0)save({tick,format:2,...count,cash,mode:mem[seat].v13eStatus?.decision?.mode,work:mem[seat].v13eStatus?.economy?.workCap})
  }
}
function collect(index,port){
  const {r,job}=build(index,'Long')
  assert.deepEqual(job,require('./pursuit-Long-lock.json').find(a=>a.index===index))
  const {home,seat,seed,rotation}=job
  const dir=path.join(root,'seat'+index)
  fs.mkdirSync(dir,{recursive:true})
  const record=path.join(dir,'events.jsonl')
  const fd=fs.openSync(record,'wx')
  const id=r.world.rooms.indexOf(home)
  const monitor=tally(home,r.world.coords[id],r.world.controllers[id],seat,row=>{
    fs.writeSync(fd,JSON.stringify(row)+'\n')
  })
  process.argv.splice(2,process.argv.length-2,rotation,job.ticks,port,seed,'PoolLong')
  const league=require('../engine/run.cjs').observe(r.league)
  require('../../v22/engine.cjs').startMatch({dir,codeCache:true,match:()=>r,
    observe(ctx){league(ctx);monitor(ctx)},
    async afterTick({tick,env,work,keys}){
      if(points.includes(tick)){
        const field='boundary-0.json'
        assert.equal(await env.hget('TRIAD_BOUNDARY_v1',field),field)
        const file=path.join(dir,tick+'.json')
        fs.copyFileSync(path.join(work,field),file,fs.constants.COPYFILE_EXCL)
        const meta={index,seed,rotation,seat,keys,tick,digest:hash(fs.readFileSync(file)),code:hash(JSON.stringify(r.modules)),engine:require('@screeps/engine/package.json').version}
        fs.writeFileSync(path.join(dir,tick+'.meta.json'),JSON.stringify(meta),{flag:'wx'})
      }
      if(tick===points.at(-1)){fs.closeSync(fd);return true}
    }})
}
if(require.main===module)collect(+process.argv[2],+process.argv[3])
module.exports={tally,collect,points,root}
