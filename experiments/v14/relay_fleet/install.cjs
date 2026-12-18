'use strict'
const fs=require('node:fs'),path=require('node:path')
const read=name=>fs.readFileSync(path.join(__dirname,name+'.js'),'utf8').replaceAll('\r\n','\n')
function change(code,old,replacement){
  if(code.split(old).length!==2)throw Error('V14 fleet integration check: '+old)
  return code.replace(old,()=>replacement)
}
function install(bot,P) {
  bot.fleet=read('fleet')
  bot.relay=read('relay')
  const long=P.steps[4]>25
  if(!long)return bot
  let s=bot.scale,a=bot.adaptive
  s=change(s,'return Math.min(36,Math.max(6,Math.ceil(roundTrip*rate/50)))',
    "return require('fleet').goal(f,Math.min(36,Math.max(6,Math.ceil(roundTrip*rate/50))),rate)")
  s=change(s,'    const body=truckBody(cap,false)',`    const n=require('fleet').bodySize(fieldDeficit[0].goal-fieldDeficit[0].carryNow)
    const body=n===6?truckBody(cap,false):[...repeat(CARRY,n),...repeat(MOVE,n)]`)
  a=change(a,'      m.out=false; delete m.dock','      m.out=false; delete m.dock; delete m.relayed14')
  a=change(a,'  const received=new Set(), usedExt=new Set()',`  const modern=controller.level>=3&&sp.room.energyCapacityAvailable>=650
  if(modern)require('fleet').observe(flows,trucks)
  const handed=modern&&need===0&&require('relay').stage(trucks,workers,controller,fields,travel,go)
  const received=new Set(), usedExt=new Set()`)
  a=change(a,'    if (!tr.memory.out) continue','    if (tr===handed) continue\n    if (!tr.memory.out) continue')
  bot.scale=s;bot.adaptive=a
  return bot
}
module.exports={install}
