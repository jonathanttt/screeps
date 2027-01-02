'use strict'
// Read confirmed births from the engine and join the previous room account.
// No extra Memory writes or player code; the 250-tick diagnostic is not a match.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
function watch(){
 const rows=[],history={},live=new Set(),tracking=new Map()
 return ({all,owner,seat,t,C,mem})=>{
   const a=mem[seat],s=a.v13e?.outposts||{},o=s.pendingN
   const units=all.filter(c=>c.type==='creep'&&owner(c)===seat)
   for(const c of units){
     const tracked=tracking.get(c._id)
     if(tracked){
       const p=a.creeps[c.name]
       if(!c.spawning)tracked.ready??=t
       if(p.line!==tracked.line||p.target!==tracked.room)tracked.redirect??={t,line:p.line,room:p.target}
       if(c.room===tracked.room)tracked.reached??=t
       if(c.store?.energy)tracked.loaded??=t
       if(tracked.loaded&&c.room===tracked.home&&!c.store?.energy)tracked.emptyHome??=t
     }
     if(live.has(c._id))continue
     live.add(c._id)
     if(!t||!c.spawning)continue
     const m=a.creeps[c.name]
     if(!m?.remote)continue
     const key=m.line,room=m.target,i=s.rooms?.[room]||{}
     const cost=c.body.reduce((n,p)=>n+C.BODYPART_COST[p.type],0)
     const active=units.filter(u=>u._id!==c._id&&a.creeps[u.name]?.line===key&&a.creeps[u.name]?.role==='rc')
     const price=active.reduce((n,u)=>n+u.body.filter(p=>p.type===C.CARRY).length*50,0)
     const entry={t,role:m.role,cost,room,line:key,reason:o?.name===c.name?o.reason:null,
       back:i.back,paid:i.paid,claims:i.reserved,gain:o?.name===c.name?o.gain:null,
       cars:active.length,capacity:price,receipt:s.harbor?.[key]?.total||0}
     if(entry.reason)assert.equal(o.cost,cost)
     rows.push(entry)
     if(m.role==='rc'){entry.home=c.room;tracking.set(c._id,entry)}
   }
   for(const [k,i] of Object.entries(s.rooms||{}))if(i.source){
     const h=history[k]||={back:i.back||0,paid:i.paid||0}
     h.incoming=(i.back||0)-h.back
     h.expense=(i.paid||0)-h.paid
   }
   return {rows,history}
 }
}
function screen(i,mode,port){
 const src=fs.readFileSync(require.resolve('./sentry-run.cjs'),'utf8')
 assert.equal(src.split('horizon=1500').length,2)
 const box={}
 new Function('require','__dirname','module',src.replace('horizon=1500','horizon=250'))(require,__dirname,box)
 const dest=path.join(__dirname,'scratch/charter/seat'+i,'14000-Dispatch-'+mode+'.json')
 return box.exports.run(i,'Medic',port,{dest,mode,watch:watch()})
}
function queue(){
 const tasks=['Shift','Dispatch','Credit','Joint'].map(m=>({key:'Dispatch-3-'+m,script:'invoice.cjs',args:[3,m],
   done:path.join(__dirname,'scratch/charter/seat3','14000-Dispatch-'+m+'.json')}))
 return require('./fork-queue.cjs').queue(tasks,2)
}
if(require.main===module)(process.argv[2]==='race'?queue():screen(+process.argv[2],process.argv[3],+process.argv[4]+10)).then(()=>process.exit(),e=>{console.error(e);process.exit(1)})
module.exports={watch,screen}
