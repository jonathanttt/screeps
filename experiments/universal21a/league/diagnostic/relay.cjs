'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
function patch(m){
  m.relay=fs.readFileSync(require.resolve('./relay-policy.js'),'utf8').replaceAll('\r\n','\n')
  for(const name of ['u18remote','he_u18remote']){
    const edit=(old,replacement)=>{
      assert.equal(m[name].split(old).length,2,old)
      m[name]=m[name].replace(old,()=>replacement)
    }
    edit('   if(miners&&q.scale>0&&d.trucks<6&&',`   const receipt=state.harbor?.[src.id]
   const relay=require('relay').quote({
     miners,work:d.work,capacity:cargo,cycle:d.cycle,charge:cost(carrier),payload,
     safe:policy==='open'&&!power&&!risk&&!info.foreign&&!(info.brake>now)&&!j.floor&&!j.hold&&ready,
     local:j.work,cars:healthy('c'),gain:q.scale,adjacent:info.path.length===2,contested:d.contested,
     received:receipt?.total||0,age:now-(receipt?.last??-1000),pending:pending.length,trucks:d.trucks})
   if(miners&&q.scale>0&&d.trucks<6&&(relay||`)
    edit('runway,src.cost)))){','runway,src.cost))))){')
    edit('    if(check)check.stage=\'ordinary\'',`    if(relay)require('relay').offer(bids,{id:src.id,priority:relay})
    if(check)check.stage='ordinary'`)
    edit(' const memory={role,remote:true,v13e:true,home,target:room,line}',` const memory={role,remote:true,v13e:true,home,target:room,line}
 if(next.relay)memory.relay=next.relay`)
    edit('  state.pendingN={name:',`  if(next.relay){
    const audit=Memory.relay||={first:0,second:0}
    audit[next.relay===1?'first':'second']++
  }
  state.pendingN={name:`)
    new Function('module','require',m[name])
  }
  const mark='pending={commit,price,role,critical:'
  assert.equal(m.fBudget.split(mark).length,2)
  m.fBudget=m.fBudget.replace(mark,mark+'!!memory.relay||')
  new Function('module','require',m.fBudget)
}
module.exports={patch}
