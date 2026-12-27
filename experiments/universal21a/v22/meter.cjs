'use strict'
// The driver publishes usedTime after serializing Memory. This is the
// integer UI reading, not the mid-loop reading or a wall-clock timer.
function stats(values){
  const a=values.filter(Number.isFinite).sort((x,y)=>x-y)
  const n=a.length
  if(!n)return {n:0}
  const round=x=>Math.round(x*1000)/1000
  return {n,mean:round(a.reduce((x,y)=>x+y,0)/n),p50:a[Math.ceil(.5*n)-1],p95:a[Math.ceil(.95*n)-1],max:a[n-1]}
}
function describe(samples){
  const cpu=samples.map(e=>e.cpu)
  return {cpu:stats(cpu),over20:cpu.filter(c=>c>20).length,memory:stats(samples.map(e=>e.memory))}
}
function meter(pubsub,id){
  const samples=[]
  pubsub.subscribe('user:'+id+'/cpu',raw=>{
    const {cpu,memory}=JSON.parse(raw)
    samples.push({cpu,memory})
  })
  return {
    samples,
    report(limit,step=5000){
      const complete=samples.length===limit&&samples.every(e=>Number.isFinite(e.cpu)&&Number.isFinite(e.memory))
      if(!complete)return {complete,received:samples.length,expected:limit}
      const periods=[]
      for(let t=0;t<limit;t+=step)periods.push({from:t+1,to:Math.min(t+step,limit),...describe(samples.slice(t,t+step))})
      return {complete,...describe(samples),periods}
    }
  }
}
module.exports={stats,describe,meter}
