'use strict'
const assert=require('node:assert/strict')
const dist=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))
function sample(home,seat,owner,mines,ctrl){
  const traces=new Map(),byTick=new Map()
  let last=-1,base
  const point=(x,y)=>[x,y]
  return {
    step(t,all,mem){
      assert.equal(t,++last)
      for(const c of all){
        if(c.room!==home||owner(c)!==seat)continue
        if(c.type==='spawn')base=point(c.x,c.y)
        if(c.type!=='creep'||c.spawning)continue
        const m=mem[seat]?.creeps?.[c.name]
        if(m?.role!=='c')continue
        const id=String(c._id)
        if(!traces.has(id))traces.set(id,[])
        const state={t,p:point(c.x,c.y),e:c.store.energy||0,refill:!!m.refill,field:m.field,
          dock:m.dock!=null}
        traces.get(id).push(state)
        byTick.set(id+':'+t,state)
      }
    },
    finish(moves){
      for(const [id,entries] of Object.entries(moves)){
        for(const [t,fatigue,intent] of entries){
          const a=byTick.get(id+':'+(t-1))
          if(a)Object.assign(a,{fatigue,intent})
        }
      }
      assert(base)
      return summarize([...traces.values()],mines,ctrl,base)
    }
  }
}
function summarize(traces,mines,ctrl,base){
  const fresh=()=>({steps:0,tired:0,denied:0,idle:0})
  const all={empty:fresh(),loaded:fresh(),cargoDecrease:0,discharges:0,nearMine:0,
    outboundTurns:0,refillTicks:0,lateRefill:0,diverted:0,renewed:0,emptySwaps:0,returnMoves:0,backtracks:0}
  const loops=[],stops=new Map()
  let covered=0
  function trip(){return {empty:fresh(),loaded:fresh(),cargo:0,refill:0,stepsOverMinimum:0}}
  for(const states of traces){
    let cycle=null,prev
    for(let k=1;k<states.length;k++){
      const a=states[k-1],b=states[k]
      if(b.t!==a.t+1){cycle=null;prev=null;continue}
      covered++
      const src=dist(a.p,b.p)
      assert(src<=1)
      const load=a.e?'loaded':'empty'
      const event=src?'steps':a.fatigue?'tired':a.intent?'denied':'idle'
      all[load][event]++
      if(cycle)cycle[load][event]++
      if(event==='denied'||event==='idle'){
        const key=a.p.join(',')
        stops.set(key,1+(stops.get(key)||0))
      }
      if(prev&&src&&dist(prev,a.p)>0&&dist(prev,b.p)===0)all.backtracks++
      if(a.e===0&&a.field!==b.field)all.emptySwaps++
      if(!a.e&&src)all.returnMoves++
      if(a.e&&b.refill){
        all.refillTicks++
        if(!a.refill){
          all.renewed++
          if(a.dock&&dist(a.p,ctrl)<=16&&dist(a.p,base)>10)all.diverted++
        }
        if(dist(a.p,ctrl)<=16)all.lateRefill++
        if(dist(b.p,ctrl)>dist(a.p,ctrl)&&dist(b.p,base)<dist(a.p,base))all.outboundTurns++
        if(cycle)cycle.refill++
      }
      if(mines.some(m=>dist(a.p,m)<=2))all.nearMine++
      if(a.e>b.e){all.cargoDecrease+=a.e-b.e;all.discharges++}
      if(cycle){
        if(b.e>a.e){
          if(!cycle.mine){
            cycle.mine=a.p
            cycle.pick=a.t
            cycle.source=mines.findIndex(m=>dist(a.p,m)<=2)
          }
          cycle.cargo+=b.e-a.e
        }
        if(a.e&&!b.e&&cycle.mine&&cycle.source>=0){
          cycle.end=a.p
          cycle.ticks=b.t-cycle.start
          cycle.destination=dist(a.p,ctrl)<=5?'controller':dist(a.p,base)<=6?'base':'other'
          cycle.stepsOverMinimum=cycle.empty.steps+cycle.loaded.steps-dist(cycle.from,cycle.mine)-dist(cycle.mine,b.p)
          assert(cycle.stepsOverMinimum>=0)
          const total=o=>Object.values(o).reduce((n,x)=>n+x,0)
          assert.equal(cycle.ticks,total(cycle.loaded)+total(cycle.empty))
          loops.push(cycle)
        }
      }
      // Anchor complete delivery-to-delivery cycles only. A transition to
      // zero with the creep still alive is observable, not necessarily a
      // transfer: unloading via a deliberate drop counts as well.
      if(a.e&&!b.e)cycle={...trip(),from:b.p,start:b.t}
      prev=a.p
    }
  }
  assert.equal(covered,[...Object.values(all.loaded),...Object.values(all.empty)].reduce((n,x)=>n+x,0))
  return {covered,vehicles:traces.length,all,loops,hotspots:[...stops.entries()].sort((a,b)=>b[1]-a[1]).slice(0,10)}
}
module.exports={sample,summarize}
