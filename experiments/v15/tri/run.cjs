'use strict'
// The third-party match uses the original, pinned 3-account room observer,
// preserving independent Game objects, movement, controller and combat rules.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const [variant,port,smoke]=process.argv.slice(2)
assert(['expand','single'].includes(variant)&&Number.isInteger(+port)&&+port>1024)
assert(!smoke||smoke==='--smoke')
const dir=path.resolve(__dirname,'../runs')
fs.mkdirSync(dir,{recursive:true})
const base=path.dirname(require.resolve(process.env.TRI_BASE||'../../../../tri-base/experiments/economy/tri/empire/world.cjs'))
let source=fs.readFileSync(path.join(base,'run.cjs'),'utf8').replaceAll('\r\n','\n')
assert.equal(createHash('sha256').update(source).digest('hex'),'971dbc26d14189c8310f59442bee4dfeec3ca6556e2b8e91d67c9a7f4d4dc5f4','Historical engine harness changed')
function patch(a,b){
  assert.equal(source.split(a).length,2,'Missing or duplicate harness anchor: '+a)
  source=source.replace(a,()=>b)
}
// Two independent processors share room jobs. Tick and account CPU budgets are unchanged.
process.env.CODEX_LOCAL_WORKERS='2'
const id=(smoke?'check-':'')+'tri-'+variant
const ticks=smoke?200:30000
patch("const [id,count='70000',strategy='empire',jobs='2']=process.argv.slice(2)",
  "const id="+JSON.stringify(id)+",count="+ticks+",strategy='empire',jobs=2")
patch("require('./world.cjs').prepare(seed,mode)","require('./adapter.cjs').prepare(variant)")
patch("const dir=path.resolve('runs',id)","const dir=path.resolve(id)")
patch("assert.equal(modules[0].adaptive,modules[1].adaptive)","assert.equal(modules[0].adaptive,modules[2].adaptive)")
patch(source.split('\n').find(l=>l.startsWith('const port=')||false),'const port='+Number(port))
patch("const resume=require('./resume.cjs')","const resume=null")
patch("const prior=process.argv[6]?resume.open(process.argv[6],dir,work,server):null",'const prior=null')
patch("const engine=require('../engine.cjs')","const engine=require(legacyEngine)")
patch('   bots.push(bot)',`   bots.push(bot)
   await server.common.storage.db.users.update({_id:bot.id},{$set:{gcl:C.GCL_MULTIPLY}})
   assert.equal(await bot.getData('gcl'),C.GCL_MULTIPLY)`)
patch('version:\'V10 both / empire\',seed,mode,rooms',"version:'V15 triad',variant,initialGcl:C.GCL_MULTIPLY,seed,mode,rooms")
patch('Math.pow((g+1)/C.GCL_MULTIPLY','Math.pow((g+C.GCL_MULTIPLY)/C.GCL_MULTIPLY')
patch("(await bots[i].getData('gcl'))-1,p.stats.upgrades","(await bots[i].getData('gcl'))-C.GCL_MULTIPLY,p.stats.upgrades")
patch('s.outside=0;s.guards=0;',`s.warehouse=base.find(o=>o.type==='storage')?.store?.energy||0
     s.cityBank=objects.filter(o=>o.room!==rooms[p.room]&&['spawn','extension','storage'].includes(o.type)&&owner(o)===i).reduce((n,o)=>n+(o.store.energy||0),0)
     s.outside=0;s.guards=0;`)
patch("if(c.name.startsWith('settler-')||c.name.startsWith('envoy-'))s.expansionCost+=cost",`if(c.name.startsWith('settler-')||c.name.startsWith('envoy-')||c.name.startsWith('surveyor-'))s.expansionCost+=cost
       if(j!==p.room)s.citySpent=(s.citySpent||0)+cost`)
patch('if(event===C.EVENT_BUILD)s.build+=data.amount',`if(event===C.EVENT_BUILD){
       s.build+=data.amount
       if(j!==players[i].room&&flags[j]===i)s.cityBuild=(s.cityBuild||0)+data.amount
     }`)
patch("if(o.type==='road')structures.push",`if(o.type==='storage')structures.push([o.x,o.y,'storage',owner(o),o.store.energy||0])
         if(o.type==='road')structures.push`)
patch('const target=k=>m.campaign',`if(i===1)return {alert:!!m.alert15,fields:[2,3].filter(f=>(m.dispatch?.mask||0)&(1<<f)).length,mask:m.dispatch?.mask||0,phase:m.budget15?.phase||null,targets:m.dispatch?.mask?[plans[i].target]:[],goal:m.campaign?.goal?plans[i].order[m.campaign.goal]:null}
       const target=k=>m.campaign`)
patch('map(f=>plans[0].order[f>>1])','map(f=>plans[i].order[f>>1])')
patch('     if(tick%500===0)await resume.save({dir,env,result,edges,seen,outbound,last})','')
patch('s.citySpawns,s.damage','s.citySpawns,s.cityBirths,s.cityUpgrades,s.damage')
const bench=new Function('require','__dirname','variant','legacyEngine',source)
if(!process.env.V15_VALIDATE_ONLY)bench(require,dir,variant,path.join(base,'../engine.cjs'))
