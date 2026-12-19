'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const runtime=fs.readFileSync(require.resolve('./economy.js'),'utf8').replaceAll('\r\n','\n')
function install(bot,cfg){
  function patch(module,a,b){
    assert.equal(bot[module].split(a).length,2,module+' changed at '+a)
    bot[module]=bot[module].replace(a,()=>b)
  }
  bot.economy16=runtime.replace('/*experiment*/{}',JSON.stringify(cfg))
  patch('adaptive','  let need=request(crew,sp,mask,order,intel)',`  const tune16=controller.level>=4?require('economy16'):null
  if(tune16)tune16.prepare(home,crew,sp)
  let need=request(crew,sp,mask,order,intel)`)
  patch('adaptive','const rank=d=>allocation','const rank=d=>(tune16&&!d.f.j?-d.f.priority16:0)+allocation')
  patch('adaptive','if (need>0 && cargo && !forecast.urgent(tr,sp)) {',
    'if (need>0 && cargo && (!tune16 || usedExt.size<tune16.params.refill) && !forecast.urgent(tr,sp)) {')
  patch('scale','function targetCarry(f,reserved){',`function targetCarry(f,reserved){
  if(f.epoch16===Game.time)return f.carry16`)
  patch('scale','  if(fieldDeficit.length){',`  const tune16=level>=4?require('economy16'):null
  const lead16=tune16?tune16.params.lead:35
  const workers=crew.filter(c=>c.memory.role==='u'||c.memory.role==='w')
  const workNow=workers.filter(c=>c.spawning||c.ticksToLive>lead16).reduce((n,c)=>n+parts(c,WORK),0)
  if(fieldDeficit.length&&(!tune16||tune16.vehicleFirst(fieldDeficit,workNow))){`)
  patch('scale',`  const workers=crew.filter(c=>c.memory.role==='u'||c.memory.role==='w')
  const workNow=workers.filter(c=>c.spawning||c.ticksToLive>35).reduce((n,c)=>n+parts(c,WORK),0)
  const maxWork=reserved?45:30`,`  const maxWork=tune16?tune16.budget(reserved,mask):(reserved?45:30)`)
  patch('scale','workers.filter(c=>c.spawning||c.ticksToLive>35).length','workers.filter(c=>c.spawning||c.ticksToLive>lead16).length')
  patch('scale','workers.filter(c=>c.spawning||c.ticksToLive>35).map','workers.filter(c=>c.spawning||c.ticksToLive>lead16).map')
}
module.exports={install}
