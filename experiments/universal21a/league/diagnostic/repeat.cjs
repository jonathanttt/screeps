'use strict'
// node league/diagnostic/repeat.cjs  (read-only, including validated partial saves)
const assert=require('node:assert/strict')
const path=require('node:path')
const {isDeepStrictEqual:equal}=require('node:util')
const {load}=require('../four/publish.cjs')
const ticks=[700,1000,10000]
const fields=['scores','flow','cost','ledger','account','holders']
const entities=['creeps','structures']

function metrics(f,i){
  if(!f)return null
  const {harvest,remoteHarvest,upgrades}=f.scores[i]
  return {harvest,remoteHarvest,delivered:f.flow[i].delivered,upgrades}
}
function sample(d){
  if(!d)return null
  const seat=d.league.roles[0],through=Math.min(d.recorded,ticks.at(-1))
  const frames=new Map(),missing=[]
  for(const f of d.frames){
    if(f.tick>through)break
    assert(!frames.has(f.tick),'duplicate T'+f.tick)
    // Leave the per-tick strategy logs behind when loading the next save.
    const {scores,flow,cost,ledger,account,holders,creeps,structures}=f
    frames.set(f.tick,{scores,flow,cost,ledger,account,holders,creeps,structures})
  }
  for(let t=1;t<=through;t=t===1?50:t+50)if(!frames.has(t))missing.push(t)
  const at=Object.fromEntries(ticks.map(t=>[t,metrics(frames.get(t),seat)]))
  return {frames,summary:{seat,through,missing,at}}
}
// Compare complete tuples as a multiset. Keep duplicates and all seat/room indices.
function sorted(rows){return rows.map(row=>JSON.stringify(row)).sort()}
function compare(a,b){
  if(!a||!b)return null
  const seat=a.summary.seat,through=Math.min(a.summary.through,b.summary.through)
  assert.equal(seat,b.summary.seat)
  let compared=0,firstOrderOnly=null,firstDifference=null,firstEntity=null,firstCandidate=null
  let firstRemoteHarvest=null
  for(const [tick,x] of a.frames){
    if(tick>through)break
    const y=b.frames.get(tick)
    if(!y)continue
    compared++
    if(!firstCandidate){
      const left=metrics(x,seat),right=metrics(y,seat)
      if(!equal(left,right))firstCandidate={tick,left,right}
    }
    // Both counters use the same harvest event log. Agreement is a cross-check,
    // not independent evidence of the cause of a divergence.
    if(!firstRemoteHarvest){
      const i=x.scores.findIndex((s,i)=>s.remoteHarvest!==y.scores[i].remoteHarvest)
      if(i>=0){
        const counters=f=>({remoteHarvest:f.scores[i].remoteHarvest,flowHarvested:f.flow[i].harvested})
        firstRemoteHarvest={tick,seat:i,left:counters(x),right:counters(y)}
      }
    }
    if(firstOrderOnly&&firstEntity&&firstDifference)continue
    const changed=fields.filter(k=>!equal(x[k],y[k]))
    const reordered=[]
    for(const k of entities){
      if(equal(x[k],y[k]))continue
      const l=sorted(x[k]),r=sorted(y[k])
      if(equal(l,r)){reordered.push(k);continue}
      changed.push(k)
      if(!firstEntity){
        const j=l.findIndex((v,i)=>v!==r[i])
        const index=j<0?l.length:j
        firstEntity={tick,field:k,left:JSON.parse(l[index]??'null'),right:JSON.parse(r[index]??'null')}
      }
    }
    if(changed.length)firstDifference??={tick,fields:changed}
    else if(reordered.length)firstOrderOnly??={tick,fields:reordered}
  }
  return {through,compared,firstOrderOnly,firstDifference,firstEntity,firstRemoteHarvest,firstCandidate}
}
function audit(){
  const original=require('../evolve/final.json').jobs[2]
  const {clean}=require('./run.cjs'),base=require('./plan.json')[0]
  assert.equal(original.id,'Playoff-645830646-2-20000')
  assert.equal(base.id,'CheckBase-645830646-2-10000')
  assert.deepEqual(clean.normalized,original.normalized)
  assert.deepEqual(base.normalized.slice(1),original.normalized.slice(1))
  assert.deepEqual(base.roles,original.roles)
  assert.equal(base.terrain,original.terrain)
  const a=sample(load(original,path.join(__dirname,'../evolve')))
  const b=sample(load(clean,__dirname)),c=sample(load(base,__dirname))
  return {original:a?.summary??null,clean:b?.summary??null,base:c?.summary??null,
    originalVsClean:compare(a,b),originalVsBase:compare(a,c),cleanVsBase:compare(b,c),
    note:'只比較共同已錄幀。firstDifference 涵蓋四席，firstCandidate 只看候選方四項指標。陣列重排本身不代表狀態改變，首次觀察到的差異無法定位實際發生時間或證明成因。'}
}
if(require.main===module)console.log(JSON.stringify(audit(),null,2))
module.exports={sample,compare,audit}
