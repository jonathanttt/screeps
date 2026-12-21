'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {gzipSync}=require('node:zlib')
const engine=require('./engine.cjs'),{plan}=require('./policy.js'),raid=require('./raid.json')
const {trace,roster,terrain,structures}=raid,{ROOM,constants:C}=engine
const offset=10000, sites=[[21,9],[26,7]], core=[[17,23],[16,24]]
const variants=[
  ['none','無防禦',0,'off'],
  ['single','單塔集火',1,'off'],
  ['pair','雙塔集火',2,'off'],
  ['healer','雙塔先打補師',2,'off','healer'],
  ['late','雙塔晚 5 tick',2,'off','focus',5],
  ...[1,2,3,4].map(d=>['delay'+d,'雙塔晚 '+d+' tick',2,'off','focus',d]),
  ...[50,60,70,80].map(e=>['bank'+e,'雙塔各 '+e+'e',2,'off','focus',0,e]),
  ['core','雙塔守出生點',2,'off','focus',0,250,core],
  ['entry','入房開保護',0,'entry'],
  ['near','接近開保護',0,'near'],
  ['hit','受傷開保護',0,'damage'],
  ['hybrid','雙塔＋風險判斷',2,'fallback'],
  ['bank60safe','各 60e＋保護',2,'fallback','focus',0,60],
  ['bank70safe','各 70e＋保護',2,'fallback','focus',0,70],
  ['empty','低電雙塔',2,'off','focus',0,20],
  ['backup','低電雙塔＋保護',2,'fallback','focus',0,20],
  ['onebackup','單塔＋保護',1,'fallback'],
  ['cooldown','低電且冷卻中',2,'fallback','focus',0,20,sites,true]
].map(([id,name,n,protection,aim='focus',delay=0,energy=250,positions=sites,cooldown=false])=>
  ({id,name,n,protection,aim,start:offset+delay,delay,energy,positions:positions.slice(0,n),cooldown}))
const byId = a=>Object.fromEntries(a.map(x=>[x._id,x]))
const own = o=>o.user==='10'
function baseWorld(option){
 const objects=structures.map(([type,x,y,hits,e],i)=>{
   const o={type,x,y,hits,hitsMax:hits,_id:'s'+i,room:ROOM}
   if(type==='controller')Object.assign(o,{user:'10',level:5,progress:271606,downgradeTime:offset+80000,
     safeModeAvailable:4,safeModeCooldown:option.cooldown?offset+5000:null})
   if(type==='source')Object.assign(o,{energy:3000,energyCapacity:3000})
   if(type==='mineral')Object.assign(o,{mineralAmount:10000,mineralType:'O'})
   if(type==='terminalNode')o.active=true
   if(type==='road')o.nextDecayTime=offset+1000
   if(type==='spawn'||type==='extension')Object.assign(o,{user:'10',store:{energy:e},storeCapacityResource:{energy:e},off:false})
   return o
 })
 for(const [i,[x,y]] of option.positions.entries()){
   assert(!(Number(terrain[50*y+x])&1) && !objects.some(o=>o.x===x&&o.y===y),'blocked tower '+x+','+y)
   assert(!trace.some(f=>f.u.some(u=>u[1]===x&&u[2]===y)),'tower on traffic '+x+','+y)
   objects.push({type:'tower',x,y,_id:'t'+i,room:ROOM,user:'10',hits:C.TOWER_HITS,hitsMax:C.TOWER_HITS,
     store:{energy:option.energy},storeCapacityResource:{energy:C.TOWER_CAPACITY},off:false})
 }
 return byId(objects)
}
function addUnit([id,x,y,hits,,e,fatigue]){
 const {body,enemy,end}=roster[id]
 // A new arrival can already include damage from the historical encounter.
 // It starts undamaged here and takes only damage delivered in this trial.
 if(roster[id].spawn>0)hits=body.length*100
 return {type:'creep',room:ROOM,_id:'u'+id,name:'unit'+id,x,y,hits,hitsMax:body.length*100,spawning:false,
    store:{energy:e},storeCapacity:body.filter(b=>b==='carry').length*50,fatigue,
    ageTime:offset+(end||1500),user:enemy?'2':'10',actionLog:{},
    body:body.map((type,i)=>({type,hits:Math.min(100,Math.max(0,hits-(body.length-1-i)*100))}))}
}
function ordersFor(objects,t,added){
  const orders={}
  for(const u of trace[t].u){
    if(u[4] || added.has(u[0]))continue
    if(Object.values(objects).some(o=>o.type==='creep'&&o.x===u[1]&&o.y===u[2]))continue
    const o=addUnit(u);objects[o._id]=o;added.add(u[0])
  }
  // Supply the observed noncombatants' next waypoints, not their outcomes.
  // The engine handles collision, fatigue, enemy AI, damage, healing and TTL.
  for(const [id,x,y,_,born] of trace[t+1]?.u||[]){
    const o=objects['u'+id]
    if(!o||!own(o)||born)continue
    const dx=Math.sign(x-o.x),dy=Math.sign(y-o.y)
    const direction=[[8,1,2],[7,0,3],[6,5,4]][dy+1][dx+1]
    if(direction)orders[o._id]={move:{direction}}
  }
  return orders
}
function snapshot(objects){
  return Object.values(objects).filter(o=>o.type==='creep').map(o=>[+o._id.slice(1),o.x,o.y,o.hits])
}
async function simulate(opt) {
 let objects=baseWorld(opt),added=new Set(),state=[],lost=[],spent=0,firstHit=null,firstLoss=null,neutral=null,activated=null,why=null,damage=0
 const ctrl=Object.values(objects).find(o=>o.type==='controller')
 for(let t=0;t<trace.length;t++){
   const tick=t+offset,orders=ordersFor(objects,t,added),all=Object.values(objects),assets=all.filter(own),
     towers=assets.filter(o=>o.type==='tower'),hostiles=all.filter(o=>o.user==='2'&&o.type==='creep')
   const frame={u:snapshot(objects),d:[],a:[],safe:ctrl.safeMode>tick?1:0,e:towers.map(o=>o.store.energy)}
   state.push(frame)
   if(!hostiles.some(o=>roster[o._id.slice(1)].role==='raider'))neutral??=t
   if(t===trace.length-1)break
   const act=plan({tick,controller:ctrl,towers,hostiles,assets},opt)
   for(const [id,target] of act.shots)orders[id]={attack:{id:target}}
   if(act.activate)orders[ctrl._id]={activateSafeMode:{}}
   const hp=byId(all.map(o=>({_id:o._id,x:o.x,y:o.y,user:o.user,hits:o.hits,type:o.type})))
   const batch=await engine.tick(objects,orders,terrain,tick)
   if(act.activate&&ctrl.safeMode>tick){activated=t;why=act.reason}
   frame.a=batch.log.filter(l=>l.event===C.EVENT_ATTACK||l.event===C.EVENT_HEAL).map(l=>{
     const o=hp[l.objectId],target=hp[l.data.targetId]
     return [o.x,o.y,target.x,target.y,l.event===C.EVENT_HEAL?'h':o.type==='tower'?'t':'a']
   })
   spent+=frame.a.filter(a=>a[4]==='t').length*C.TOWER_ENERGY_COST
   for(const d of batch.inserted){
     if(d.type!=='tombstone'||!own(d)||d.creepTicksToLive<=1)continue
     const id=+d.creepId.slice(1);firstLoss??=t+1;lost.push([t+1,id])
   }
   for(const o of Object.values(hp)){
     if(!own(o)||!o.hits)continue
     let n=objects[o._id]?.hits
     if(n==null&&!lost.some(([at,k])=>at===t+1&&'u'+k===o._id))continue
     const delta=Math.max(0,o.hits-(n||0))
     if(delta){firstHit??=t+1;damage+=delta}
   }
   for(const o of Object.values(objects))if(o.interRoom&&own(o))delete objects[o._id]
 }
 for(const [t,id] of lost)state[t].d.push(id)
 const result={id:opt.id,name:opt.name,positions:opt.positions,energy:opt.n?opt.energy:0,protection:opt.protection,aim:opt.aim,delay:opt.delay,activated,why,
    firstHit,firstLoss,neutral,damage,lost:lost.length,spent,build:opt.n*C.CONSTRUCTION_COST.tower,shots:spent/10}
 return {result,state}
}
async function main(){
 engine.init(terrain)
 const rows=[]
 for(const opt of variants.filter(x=>!process.argv[2]||process.argv[2]===x.id)){
   const {result,state}=await simulate(opt)
   console.log(JSON.stringify(result));rows.push({result,state})
 }
 if(process.argv[2])return
 const dir=path.resolve(__dirname,'../../v17/defense')
 fs.mkdirSync(dir,{recursive:true})
 const clean=trace.map(({u,d,a,progress},t)=>({u:u.filter(c=>!c[4]&&c[3]>0).map(c=>c.slice(0,4)),d:trace[t+1]?.d||[],progress,
  a:a.map(([id,x,y,k])=>{const z=u.find(c=>c[0]===id);return [z[1],z[2],x,y,k]})}))
 const roles=Object.fromEntries(Object.entries(roster).map(([id,o])=>[id,[o.role,o.body.length*100]]))
 const out={terrain,structures,roles,ticks:trace.length-1,real:clean,rows}
 const columns=Object.keys(rows[0].result).filter(c=>c!=='positions')
 const csv=[columns.join(','),...rows.map(r=>columns.map(c=>r.result[c]??'').join(','))].join('\n')+'\n'
 fs.writeFileSync(path.join(dir,'results.csv'),csv)
 fs.writeFileSync(path.join(dir,'raid.bin'),gzipSync(JSON.stringify(out),{level:9}))
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1})
module.exports={variants,simulate}

