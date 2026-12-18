'use strict'
const fs=require('node:fs'),path=require('node:path')
const {generate,plan}=require('./world.cjs')
const cache=new Map()
function expand({plan:p}){
  const key=p.seed+':'+p.site
  if(!cache.has(key)){
    const world=generate(p.seed)
    cache.set(key,{...world,...plan(world,p.site)})
  }
  const config={...cache.get(key),...p}
  if(p.strategy==='flow')Object.assign(config,require('./layout.cjs')(config))
  if(p.design)config.kit=require('./equipment.cjs').kit(config)
  return config
}
function modules(entry,p=expand(entry)){
  if(!['adaptive','flow'].includes(p.strategy))throw Error('Unknown strategy')
  const code={main:fs.readFileSync(path.join(__dirname,p.strategy+'.js'),'utf8'),plan:'module.exports='+JSON.stringify(p)}
  if(p.design){
    if(p.strategy!=='adaptive')throw Error('Equipment needs the adaptive dispatch roster')
    code.equip=fs.readFileSync(path.join(__dirname,'equip.js'),'utf8')
    code.main+="\nrequire('equip')(roster,P.kit)\n"
  }
  return code
}
module.exports=Object.assign(modules,{expand})
