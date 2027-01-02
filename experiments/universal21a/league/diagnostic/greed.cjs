'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
function patch(m){
  m.greed=fs.readFileSync(require.resolve('./greed-policy.js'),'utf8').replaceAll('\r\n','\n')
  for(const k of ['u18remote','he_u18remote']){
    const edit=(a,b)=>{
      assert.equal(m[k].split(a).length,2,a)
      m[k]=m[k].replace(a,()=>b)
    }
    edit('   const heavy=cap',`   const growth=require('greed')
   const safe=ready&&policy==='open'&&!recall&&reach&&!info.foreign&&!info.until&&!power&&
    !(info.brake>now)&&!j.floor&&!j.coverBid&&!j.hold&&healthy('c')>=2&&healthy('u')&&j.work>=8
   const funds=state.delivered-state.reinvest
   const expand=growth.scale({src,receipt:state.harbor?.[src.id],info,cycle:d.cycle,now,cap,
    safe:safe&&!d.contested,credits:funds})
   const heavy=expand||cap`)
    edit('    if(untested&&',`    const early=untested&&growth.launch({safe:safe&&!d.contested,time:now-trial.at,
      firstPair:team.some(t=>t.memory.role==='rc'&&t.memory.line!==src.id),cycle:d.cycle,
      net:gain,cost:charge+(role==='rm'&&!cargo?cost(car):0),funded:funds,paid:trial.paid,
      mature:info.back>info.paid&&info.back>=1800})
    if(!early&&untested&&`)
    edit('    bids.push({role,room:name,body,gain,reason,line:src.id,charge,debit,d,lease:marker,',
      `    bids.push({role,room:name,body,gain,reason,line:src.id,charge,debit,d,lease:marker,
     growth:early?'launch':role==='rm'&&expand?'drill':null,`)
    edit('   const receipt=state.harbor?.[src.id]',`   const receipt=state.harbor?.[src.id]
   if(safe&&d.work>=4&&d.trucks<6&&!pending.length&&!d.contested&&funds>=cost(carrier)+650&&
      receipt?.total>=1500&&now-receipt.last<Math.max(300,d.cycle*3)&&info.ctrl&&cap>=650&&
      !info.reserved&&!team.some(c=>c.memory.role==='rv')&&cargo>=d.cycle*4){
     const gain=growth.fleet({cycle:d.cycle,cargo,payload,work:d.work,price:cost(carrier),steps:src.cost})
     if(gain>300)bids.push({role:'rc',room:name,body:carrier,gain,reason:'forward',
       line:src.id,charge:cost(carrier),debit:cost(carrier),d,growth:'fleet',rank:650+gain/5})
   }`)
    edit('  if(info.reserved)ctl.held[name]=now',`  if(policy==='open'&&reach&&ready&&!power&&room&&!info.foreign&&!info.until&&!(info.brake>now)&&
     healthy('c')>=2&&healthy('u')&&j.work>=8&&!j.hold&&!j.coverBid&&!j.floor&&info.back>=1300)
    require('greed').boost({name,all,info,bids,team,now,cap,credits:state.delivered-state.reinvest})
  if(info.reserved)ctl.held[name]=now`)
    edit(' if(next.relay)memory.relay=next.relay',` if(next.growth)memory.growth=next.growth
 if(next.relay)memory.relay=next.relay`)
    new Function('module','require',m[k])
  }
  m.fBudget=m.fBudget.replace('const critical=role', 'const critical=!!memory.growth||role')
  new Function('module','require',m.fBudget)
  return m
}
module.exports={patch}
