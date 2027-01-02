'use strict'
// Bounded, read-only survey. Store aggregates, never IDs, user names or Memory.
const fs=require('node:fs'),path=require('node:path')
const {setTimeout:pause}=require('node:timers/promises')
const targets=Array.from({length:25},(_,i)=>'E'+(51+i%5)+'N'+(15+Math.floor(i/5)))
function describe(room,objects){
  const of=t=>objects.filter(x=>x.type===t)
  const ctrl=of('controller')[0],ore=of('mineral')[0]
  const res={room,rcl:ctrl?.level||0,reserved:!!ctrl?.reservation,sources:of('source').length,ore:ore?.mineralType,remaining:ore?.mineralAmount}
  if(!ctrl?.user)return res
  const owned=t=>of(t).filter(x=>x.user===ctrl.user)
  for(const t of ['spawn','tower','extractor','lab','terminal','factory'])res[t]=owned(t).length
  res.stock=owned('storage')[0]?.store?.energy||0
  res.labs=owned('lab').flatMap(x=>Object.keys(x.store||{}).filter(k=>k!=='energy'&&x.store[k]>0)).sort()
  res.compounds=Object.keys(owned('terminal')[0]?.store||{}).filter(x=>/^[A-Z][A-Z0-9]+$/.test(x)).sort()
  res.boosts=[...new Set(owned('creep').flatMap(x=>x.body.map(y=>y.boost).filter(Boolean)))].sort()
  return res
}
async function get(url){
  const r=await fetch('https://screeps.com/api/game/'+url,{signal:AbortSignal.timeout(12000)})
  if(!r.ok)throw Error(r.status)
  const d=await r.json()
  if(!d.ok)throw Error(d.error)
  return d
}
async function run(){
  const start=(await get('time?shard=shard3')).time,rows=[]
  for(const room of targets){
    await pause(400)
    const {objects}=await get('room-objects?shard=shard3&room='+room)
    const row=describe(room,objects)
    rows.push(row)
    console.log(room,row.rcl,row.ore,row.lab||0,row.labs?.join('/'),row.boosts?.join('/'))
  }
  const end=(await get('time?shard=shard3')).time
  fs.writeFileSync(path.join(__dirname,'survey-'+start+'.json'),JSON.stringify({start,end,rows},null,2)+'\n',{flag:'wx'})
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1})
module.exports={describe}
