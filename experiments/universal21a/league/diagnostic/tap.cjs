'use strict'
const assert=require('node:assert/strict')
function fill(m,sp,need,remaining,energy,ok){
  if(!need||!remaining||!m.store[energy]||!m.pos.isNearTo(sp))return 0
  const n=Math.min(need,remaining,m.store[energy])
  return m.transfer(sp,energy,n)===ok?n:0
}
function patch(old){
  const m={...old,tap:'module.exports='+fill.toString()}
  for(const key of ['u18adaptive','he_u18adaptive']){
    function edit(a,b){
      assert.equal(m[key].split(a).length,2,a)
      m[key]=m[key].replace(a,()=>b)
    }
    const posts='const posts = choice?.adjacent.length>=2 ? choice.adjacent.slice(0,3) : [original]'
    edit(posts,posts+'\n    posts.sort(by(p=>dist(p,base)===1?0:1))')
    edit('    let need = war?.restart','    let remainingTap = sp.store.getFreeCapacity(E)\n    let need = war?.restart')
    edit('        if (!trucks.length && need && (m.memory.shuttle',`        // Only divert a miner already standing on its designated tile.
        // A successful transfer may be followed by harvest, never a
        // second transfer from this miner during the same tick.
        const tapped=m.pos.isEqualTo(post)&&m.pos.isNearTo(src)&&
          require('tap')(m,sp,need,remainingTap,E,OK)
        if(tapped){
          need-=tapped
          remainingTap-=tapped
          m.memory.shuttle=false
        }
        if (!tapped && !trucks.length && need && (m.memory.shuttle`)
    edit('let space = m.store.getFreeCapacity(E)\n        if (free && m.store[E]',`let space = m.store.getFreeCapacity(E)+(tapped||0)
        if (!tapped && free && m.store[E]`)
    new Function('module','require',m[key])
  }
  return m
}
function observer(job,r){
  const seat=job.seat,home=r.players[seat].room
  const mines=r.world.coords[home],seen=new Map()
  const report={placement:job.site,first:null,all:0,shared:0,count:0,checkpoints:[]}
  let spawn
  function near(a,[x,y]){return Math.max(Math.abs(x-a.x),Math.abs(y-a.y))<=1}
  return ({tick,all,owner,mem,logs,C,result})=>{
    if(!spawn)spawn=all.find(o=>o.type==='spawn'&&owner(o)===seat)
    assert(spawn&&spawn.room===job.home)
    if(tick===1)assert.deepEqual([spawn.x,spawn.y],job.site.best.pos)
    for(const e of JSON.parse(logs[home]||'[]')){
      if(e.event!==C.EVENT_TRANSFER||String(e.data.targetId)!==String(spawn._id)||e.data.resourceType!=='energy')continue
      report.all+=e.data.amount
      // Eligibility is measured before movement. A delivery and a move
      // may happen on the same tick. Count both policies on this basis.
      if(seen.has(String(e.objectId))){
        report.first??=tick
        report.shared+=e.data.amount
        report.count++
      }
    }
    seen.clear()
    for(const o of all)if(o.type==='creep'&&o.room===job.home&&owner(o)===seat&&
      mem[seat].creeps?.[o.name]?.role==='m'&&near(o,[spawn.x,spawn.y])&&mines.some(p=>near(o,p)))
        seen.set(String(o._id),true)
    if([500,1000,5000,10000,15000,20000].includes(tick)){
      report.checkpoints.push({tick,all:report.all,shared:report.shared,count:report.count})
      console.log('tap',tick,report.shared,report.all,report.count)
    }
    if(tick===job.ticks)result.berth=report
  }
}
function lock(){
  const {build}=require('./pursuit.cjs'),jobs=[]
  for(const v of ['Berth','Tap']){
    const list=[3,4].map(i=>build(i,v).job)
    for(const j of list){
      const ref=require('./pursuit-Dry-lock.json').find(a=>a.index===j.index)
      for(const k of ['seat','home','seed','terrain','rotation','ticks','roles'])assert.deepEqual(j[k],ref[k])
      for(const i of j.roles.slice(0,3))assert.equal(j.hashes[i],ref.hashes[i])
      assert(j.site.best)
      assert.notDeepEqual(j.site.best.pos,j.site.original.pos)
      if(v==='Berth')assert.deepEqual(j.hashes,ref.hashes)
      else{
        assert.deepEqual(j.site,jobs.find(a=>a.index===j.index).site)
        assert.notEqual(j.hashes[j.seat],ref.hashes[j.seat])
      }
    }
    assert.equal(new Set(list.map(j=>j.normalized[3])).size,1)
    require('./pool.cjs').saveOnce('pursuit-'+v+'-lock.json',list)
    jobs.push(...list)
  }
  return jobs
}
function tasks(){
  return lock().map(j=>({key:j.id,script:'pursuit.cjs',args:['run',j.index,j.variant],done:require('./pursuit.cjs').file(j.id)}))
}
module.exports={fill,patch,observer,lock,tasks}
if(require.main===module){
  if(process.argv[2]==='race')require('./fork-queue.cjs').queue(tasks(),4).catch(e=>{console.error(e);process.exitCode=1})
  else console.table(lock().map(j=>[j.variant,j.index,...j.site.best.pos,j.hashes[j.seat].slice(0,10)]))
}
