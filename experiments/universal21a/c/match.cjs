'use strict'
const fs=require('fs'),assert=require('node:assert/strict')
const grid=require('../../v9/grid.cjs')
const v8=require('../../v8/world.cjs')
const v10=require('../../v10/plan.cjs')
const src=fs.readFileSync(require.resolve('../../v9/grid.cjs'),'utf8')
const text=src.slice(src.indexOf('const coord='),src.indexOf('function prepare('))
 .replace('const home=i?8:0,','const home=homes[i],')
 .replace('adjacent(home).map(d=>home+d)','adjacent(home).map(d=>home+d).filter(j=>!homes.includes(j))')
 .replace('for(const room of [via,4])','for(const room of [via])')
 .replace('if(target===4)order.push(choice.via)','')
const plan=new Function('rooms','assert','homes',text+'\nreturn makePlan')
const hash=o=>require('crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')
const seeds=[717435,506978,673934]
const adjacent=i=>[i-1,i+1,i-3,i+3].filter(k=>k>=0&&k<9&&Math.abs(i%3-k%3)<=1)
const cache=new Map()
function arena(seed){
 if(cache.has(seed))return cache.get(seed)
 const w=grid.board(seed)
 const sites=[]
 for(let i=0;i<9;i++){
   const place=v8.plan(v8.generate(i&&i!==8?seed+'-room-'+i:seed),'local')
   const spawn=i===8?place.spawn.map(x=>49-x):place.spawn
   assert.equal(w.terrain[i][spawn[0]+50*spawn[1]],'0')
   sites.push({i,spawn,cost:place.score})
 }
 const layouts=[]
 for(let a=0;a<7;a++)for(let b=a+1;b<8;b++)for(let c=b+1;c<9;c++){
   const h=[a,b,c]
   if(!h.every(i=>adjacent(i).filter(j=>!h.includes(j)).length>=2))continue
   const open=w.rooms.map((_,j)=>j).filter(j=>!h.includes(j))
   const reach=new Set([open[0]])
   for(const i of reach)for(const j of adjacent(i))if(open.includes(j))reach.add(j)
   if(reach.size<open.length)continue
   layouts.push({h,cost:h.reduce((s,i)=>s+sites[i].cost,0)})
 }
 const homes=layouts.sort((a,b)=>a.cost-b.cost)[0].h
 w.spawns=homes.map(h=>sites[h].spawn)
 const make=plan(grid.rooms,assert,homes)
 const plans=homes.map((_,i)=>make(w,i,'open'))
 const base=v10.prepare(seed,'open','both').modules[0]
 const obj={w,homes,sites,plans,base}
 cache.set(seed,obj)
 return obj
}
function match(seed,rotation,variant){
 assert(['B','C','N'].includes(variant)&&[0,1,2].includes(rotation))
 const {w,homes,sites,plans,base}=arena(seed)
 const modules=[],versions=['V18.C','V21.A','V10']
 const candidate=(4-rotation)%3
 const players=homes.map((room,i)=>{
   const version=versions[(i+rotation)%3],name=w.rooms[room]
   let build,code
   if(version==='V10'){
     code={...base,plan:'module.exports='+JSON.stringify(plans[i])}
     build='both/open'
   }else{
     const compiler=version==='V18.C'?require('../../universalc/build.cjs'):require('../build.cjs')
     const obj=compiler.compile(name,'shard3')
     build=obj.manifest.version;code=obj.modules
     if(i===candidate){
       code=require('../b/policy.cjs').install(code,'C',null)
       code=require('../b/dual.cjs').install(code)
       if(variant!=='B'){
         code=require('./economy.cjs').install(code)
         code=require('./retreat.cjs').install(code)
       }
     }else if(variant!=='N'){
       const patrol=adjacent(homes[candidate]).filter(n=>!homes.includes(n)).map(n=>w.rooms[n])
       require('./patrol.cjs').install(code,patrol,['West','East','North'][candidate],homes.map(h=>w.rooms[h]))
     }
   }
   modules.push(code)
   return {version,room,spawn:w.spawns[i],build,hash:hash(code),milestones:{},
     stats:{rcl:1,progress:0,upgrades:0,harvest:0,remoteHarvest:0,returned:0,alive:0,bank:300,mode:null,attacks:0,reserve:0,outside:0,hitsTaken:0,switches:0,retreats:0,partial:0,reassigned:0,reused:0,reharvest:0,reupgrade:0,delivered:0,rooms:{}}}
 })
 return {world:w,players,modules,candidate,pressure:variant!=='N',sites}
}
module.exports={arena,match,seeds,adjacent}
