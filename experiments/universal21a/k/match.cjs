'use strict'
const assert=require('node:assert/strict'),base=require('../j/match.cjs')
const hash=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')
function match(seed,i,v){
  assert.equal(v,'K')
  const r=base.match(seed,i,'J'),k=r.candidate,m=r.modules[k]
  m.kControl=require('node:fs').readFileSync(require.resolve('./policy.cjs'),'utf8').replaceAll('\r\n','\n')
  function patch(key,from,to){
    assert.equal(m[key].split(from).length,2,key+' hook '+from)
    m[key]=m[key].replace(from,()=>to)
  }
  patch('iCampaign','if(army(c)>0)book.danger[room.name]={tick:now,victim:c.owner.username,until:now+(c.ticksToLive||0)}',
    `if(army(c)>0){
         const old=book.danger[room.name]?.tick===now?book.danger[room.name]:null
         book.danger[room.name]={tick:now,victim:c.owner.username,until:Math.max(old?.until||0,now+(c.ticksToLive||0)),
           power:army(c)+(old?.power||0),hp:c.hits+(old?.hp||0)}
       }`)
  patch('iCampaign','const support=exposed','let support=exposed')
  patch('iCampaign',' const scout=live',` s.k=require('kControl').invest(s.j,sp,own,before,target,exposed,danger)
 if(exposed&&s.k.reopenGain>s.j.guardCost)support=true
 const scout=live`)
  for(const p of ['', 'he_']){
    patch(p+'u18remote','selectLine(options,previous,now,state.selectedAt??now,open,recall)',
      "require('kControl').choose(selectLine,options,previous,now,state.selectedAt??now,open,recall,units)")
  }
  r.players[k].hash=hash(m)
  r.remoteHash=hash(base.locked.flatMap(key=>[m[key],m['he_'+key]]))
  return r
}
module.exports={...base,match}
