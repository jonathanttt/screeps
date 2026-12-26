'use strict'
const assert=require('node:assert/strict')
const pairs={FE:['F','E'],FV:['F','VF'],EV:['E','VE'],FH:['F','HF'],EH:['E','HE']}
const defaults={upgrade:1,units:0.5,industry:0.5,defense:0.5,rate:0}
const keys=Object.keys(defaults),fields=['liquid',...keys]
const limits={upgrade:1.5,units:1,industry:1,defense:1,rate:3000}
const dict=(list,f)=>Object.fromEntries(list.map(k=>[k,f(k)]))
const sum=a=>a.reduce((x,y)=>x+y,0)
const delta=(a,b)=>dict(fields,k=>a[k]-b[k])
const value=(d,w=defaults)=>d.liquid+sum(keys.map(k=>d[k]*w[k]))
const sign=x=>Math.abs(x)<1e-7?0:Math.sign(x)
const grid=dict(keys,k=>Array.from({length:1+limits[k]/(k==='rate'?500:0.25)},(_,i)=>i*(k==='rate'?500:0.25)))
function variance(a){
 const mean=sum(a)/a.length
 return sum(a.map(x=>(x-mean)**2))/a.length
}
function sensitivity(d){
 assert(fields.every(k=>Number.isFinite(d[k])))
 const parts=dict(keys,k=>variance(grid[k])*d[k]**2)
 const total=sum(Object.values(parts))
 const shares=dict(keys,k=>total?parts[k]/total:0)
 const baseline=value(d)
 const roots=dict(keys,k=>d[k]?defaults[k]-baseline/d[k]:null)
 const counts=[0,0,0]
 let min=Infinity,max=-Infinity
 function visit(i,x){
   if(i===keys.length){
     counts[1+sign(x)]++
     min=Math.min(min,x);max=Math.max(max,x)
     return
   }
   const k=keys[i]
   for(const w of grid[k])visit(i+1,x+w*d[k])
 }
 visit(0,d.liquid)
 const [losses,ties,wins]=counts
 return {n:sum(counts),wins,ties,losses,shares,roots,baseline,min,max,delta:d}
}
const surplus=p=>p.liquid+p.upgrade
function series(points){
 return points.map((p,i)=>{
   assert.equal(p.tick,i*250)
   const start=points[Math.max(i-12,0)]
   return {...p,rate:i?(surplus(p)-surplus(start))/(p.tick-start.tick):0}
 })
}
function aggregate(runs){
 return series(runs[0].map((p,i)=>dict(Object.keys(p).filter(k=>k!=='rate'),k=>
   k==='tick'?p.tick:sum(runs.map(r=>r[i][k])))))
}
// Six separate forecast windows per map. Predictors use only data through t.
// The overlapping history and shared maps make these dependent observations.
function validate(runs,a,b){
 let hit=0,baselineHit=0,actualTies=0,n=0
 for(const r of runs){
   for(let i=12;i<=42;i+=6){
     const gap=(t,fn)=>fn(r[a][t])-fn(r[b][t])
     const truth=sign(gap(i+6,surplus)-gap(i,surplus))
     if(!truth){actualTies++;continue}
     n++
     hit+=Number(sign(gap(i,p=>p.rate))===truth)
     baselineHit+=Number(sign(gap(i,p=>p.upgrade)-gap(i-12,p=>p.upgrade))===truth)
   }
 }
 return {n,hit,baselineHit,actualTies}
}
function analyze(runs,seeds){
 assert.equal(runs.length,seeds.length)
 const data=dict(Object.keys(runs[0]),k=>aggregate(runs.map(r=>r[k])))
 const sensitivityByPair={},validation={}
 for(const [key,[a,b]] of Object.entries(pairs)){
   const d=delta(data[a].at(-1),data[b].at(-1))
   const maps=runs.map((r,i)=>{
     const m=delta(r[a].at(-1),r[b].at(-1))
     const result=sensitivity(m)
     return {seed:seeds[i],delta:m,baseline:result.baseline,wins:result.wins,omit:value(d)-result.baseline}
   })
   sensitivityByPair[key]={...sensitivity(d),maps}
   validation[key]=validate(runs,a,b)
 }
 return {series:data,sensitivity:sensitivityByPair,validation,defaults,grid,pairs,seeds}
}
module.exports={series,aggregate,validate,sensitivity,analyze,value,delta,defaults}
