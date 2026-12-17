// Bounded search over fixed economic recipes. No user code is evaluated.
'use strict'
;(function(scope){
  const engine = typeof module === 'object' ? require('./economy.js') :
    (importScripts('economy.js?v=3'), scope.Economy)
  const names=['harvester','miner','carrier','builder','upgrader']
  const prices=[100,50,50,80,150,10,250,600]
  const cost=body=>body.reduce((sum,n,i)=>sum+n*prices[i],0)
  const size=c=>names.reduce((s,k)=>s+cost(c.roles[k].body)*c.roles[k].count,0)
  const fingerprint=c=>[c.near,...names.map(k=>{
    const r=c.roles[k]
    return r.count ? r.count+':'+r.body.join(',') : '-'
  })].join('|')

  function order(a,b,goal){
    if(typeof goal==='number'){
      if(a.hit!==b.hit)return (a.hit??Infinity)-(b.hit??Infinity)
      if(a.hit===null && a.upgrades!==b.upgrades)return b.upgrades-a.upgrades
    }else{
      const key=goal==='harvest'?'harvested':'upgrades'
      if(a[key]!==b[key])return b[key]-a[key]
    }
    return a.cost-b.cost || a.trial-b.trial
  }

  function search({config,goal,budget,seed=42},progress=()=>{}){
    if(![2,3,'harvest','upgrade'].includes(goal)||![40,120,500].includes(budget))throw Error('搜尋參數不符')
    if(typeof goal==='number' && config.level>=goal)throw Error('目標必須高於起始等級')
    let state=seed>>>0
    function random(){
      state=(Math.imul(state,1664525)+1013904223)>>>0
      return state/4294967296
    }
    const int=n=>Math.floor(random()*n)
    const pick=a=>a[int(a.length)]
    const cap=({1:300,2:550,3:800,8:12300})[config.level]
    const recipes={}
    // Generate affordable WORK / CARRY / MOVE mixes; miners drop on the ground.
    for(const k of names){
      const choices=recipes[k]=[]
      for(let w=0;w<=5;w++)for(let c=0;c<=6;c++)for(let m=1;m<=6;m++){
        if((k==='carrier')!==(w===0)||(k==='miner')!==(c===0))continue
        if(m>w+c||m>Math.max(1,k==='miner'?2:6))continue
        const body=[w,c,m,0,0,0,0,0]
        if(cost(body)<=cap)choices.push(body)
      }
    }
    const rows=[],elite=[],seen=new Set()
    const compare=(a,b)=>order(a,b,goal)
    let hits=0
    function evaluate(c){
      const id=fingerprint(c)
      if(seen.has(id))return
      seen.add(id)
      const metrics=engine.evaluate(c,goal)
      if(metrics.hit!==null)hits++
      const row={config:c,trial:rows.length+1,cost:size(c),...metrics}
      rows.push(row)
      elite.push(row);elite.sort(compare)
      if(elite.length>8)elite.pop()
      if(rows.length===1||rows.length%5===0||rows.length===budget)
        progress({count:rows.length,hits,baseline:rows[0],best:elite[0]})
    }
    evaluate(structuredClone(config))

    function candidate(counts,near,bodies){
      const roles={}
      names.forEach((k,i)=>{
        const body=bodies?.[i]
        roles[k]={count:counts[i],body:body?body.concat(0,0,0,0,0):pick(recipes[k])}
      })
      return {level:config.level,ticks:config.ticks,roles,near}
    }
    // Start from several distinct production plans, then explore their neighbours.
    const seeds=[
      [[1,6,4,0,10],3],[[2,5,4,0,12],2],[[1,6,4,1,9],3],
      [[1,4,3,0,8],1],[[3,5,3,0,10],2],[[2,6,5,0,14],3],
      [[1,6,2,0,2],3],[[1,1,1,0,1],1],[[2,0,0,0,1],0],
      [[1,0,0,0,1],0],[[1,6,0,0,0],3],[[3,6,3,2,6],3]
    ]
    for(const [counts,near] of seeds){
      evaluate(candidate(counts,near,[[1,1,1],[2,0,1],[0,3,3],[1,1,1],[2,1,1]]))
    }
    if(cap>=550)for(const n of [1,2,3,4]){
      evaluate(candidate([1,2,3,0,10],1,[[1,1,1],[5,0,1],[0,4,4],[1,1,1],[3,2,n]]))
    }
    function explore(){
      const n=2+int(9)
      const near=Math.min(8,Math.max(0,n-8,Math.min(n,Math.floor(n/2)+int(5)-2)))
      return candidate([int(5),n,1+int(6),int(4),goal===2?1+int(4):1+int(16)],near)
    }
    function vary(){
      const parent=random()<0.45?elite[0]:pick(elite)
      const c=structuredClone(parent.config)
      const changes=1+int(3)
      for(let j=0;j<changes;j++){
        const k=pick(names),r=c.roles[k],action=random()
        if(action<0.36)r.body=pick(recipes[k])
        else if(action<0.75){
          r.count=Math.max(0,Math.min(16,r.count+pick([-2,-1,1,2])))
          // An inactive role in the editor may have a blank or incomplete body.
          const [w,carry,m]=r.body
          if(r.count&&(!m||(!w&&k!=='carrier')||(!carry&&k!=='miner')||cost(r.body)>12300)){
            r.body=pick(recipes[k])
          }
        }
        else if(action<0.92)c.near+=pick([-2,-1,1,2])
        else c.roles[k]=structuredClone(pick(elite).config.roles[k])
      }
      const n=c.roles.miner.count
      c.near=Math.max(0,n-8,Math.min(8,n,c.near))
      return c
    }
    let skips=0
    while(rows.length<budget){
      const c=skips>6||random()<0.25?explore():vary()
      const n=rows.length
      evaluate(c)
      skips=rows.length===n?skips+1:0
      if(skips>100)throw Error('找不到新的候選配置')
    }
    return {baseline:rows[0],hits,rows:rows.sort(compare)}
  }
  if(typeof module==='object')module.exports={search,order}
  else scope.onmessage=({data})=>{
    try{
      const result=search(data,progress=>scope.postMessage({progress}))
      scope.postMessage({result})
    }catch(error){scope.postMessage({error:error.message})}
  }
})(globalThis)
