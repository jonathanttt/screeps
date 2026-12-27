'use strict'
const assert=require('node:assert/strict')
const {income}=require('../engine/score.cjs')
const {measures}=require('../../v22/publish.cjs')
const {weights,short,rounds}=require('./draw.json')
const mean=arr=>arr.reduce((a,b)=>a+b,0)/arr.length
function score(d,i){
  const f=d.frames.at(-1),end=d.frames.length-1,old=d.frames[end-100]
  assert.equal(f.tick-old.tick,5000)
  const r=measures(d.frames,end,i)
  const tail=(income(f,i)-income(old,i))/5000
  const delivery=[1,2,3,4,5].map(k=>(d.frames[end-20*(k-1)].flow[i].delivered-d.frames[end-20*k].flow[i].delivered)/1000)
  const lost=f.account.combat.reduce((sum,row,a)=>sum+(a===i?0:row[i].lostCost),0)
  const lowDelivery=[...delivery].sort((a,b)=>a-b)[1]
  return {version:d.players[i].version,seat:i,growth:r.score,tail,lowDelivery,survival:-lost,
    delivery,upgrades:r.upgrades,delivered:r.delivered,military:r.military,dead:r.losses}
}
function select(rows,names){
  assert.equal(rows.length,names.length*short.length)
  assert(Math.abs(Object.values(weights).reduce((a,b)=>a+b,0)-1)<1e-8)
  const pts=[]
  for(const seed of short){
    const set=rows.filter(r=>r.seed===seed)
    assert.deepEqual(set.map(s=>s.version).sort(),[...names].sort())
    assert.equal(new Set(set.map(r=>r.seat)).size,1)
    for(const s of set){
      let numerator=0
      for(const [k,w] of Object.entries(weights)){
        assert(Number.isFinite(s[k]))
        const beaten=set.reduce((n,r)=>n+(r===s?0:s[k]===r[k]?0.5:Number(s[k]>r[k])),0)
        const units=Math.round(w*100)
        assert.equal(units/100,w)
        numerator+=units*(2*beaten)
      }
      pts.push({...s,numerator,fitness:numerator/(200*(set.length-1))})
    }
  }
  const table=names.map(version=>{
    const group=pts.filter(r=>r.version===version)
    const o={version,worst:Math.min(...group.map(r=>r.fitness))}
    o.fitness=mean(group.map(r=>r.numerator))/(200*(names.length-1))
    for(const k of [...Object.keys(weights),'upgrades','delivered','military','dead'])o[k]=mean(group.map(r=>r[k]))
    return o
  }).sort((a,b)=>b.fitness-a.fitness||b.worst-a.worst||b.growth-a.growth||a.version.localeCompare(b.version))
  return {table,top:table.slice(0,2).map(r=>r.version),pts}
}
function judge(rows,top){
  const maps=rounds.map(seed=>{
    const data=rows.filter(r=>r.seed===seed)
    assert.equal(data.length,16)
    const table=[...top,'B','C'].map(version=>{
      const g=data.filter(r=>r.version===version)
      for(const k of ['rotation','seat'])assert.deepEqual(g.map(r=>r[k]).sort(),[0,1,2,3])
      const row={version}
      for(const k of [...Object.keys(weights),'upgrades','delivered','military','dead'])row[k]=mean(g.map(r=>r[k]))
      return row
    }).sort((a,b)=>b.growth-a.growth)
    return {seed,table,winner:table[0].growth>table[1].growth?table[0].version:null}
  })
  const repeat=top.filter(name=>maps.every(m=>m.winner===name))
  const evidence=top.map(name=>{
    const beats=k=>maps.every(m=>{
      const v=m.table.find(r=>r.version===name)
      return m.table.filter(r=>r!==v).every(r=>v[k]>r[k])
    })
    return {name,growth:beats('growth'),tail:beats('tail'),lowDelivery:beats('lowDelivery')}
  })
  return {maps,repeat,evidence,rows}
}
module.exports={score,select,judge}
