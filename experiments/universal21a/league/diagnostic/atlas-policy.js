'use strict'
// Player code. A missing controller observation never grants a monopoly.
// Only cache graph edges, fresh controller observations and our own decisions.
function begin(home,neighbors,book,rooms,exits,now){
  const intel=Memory.atlas ||= {edges:{},sight:{},audit:{}}
  const a=intel.audit
  const around=intel.edges
  for(const name of neighbors)if(!around[name]||now%500===0){
    const out=exits(name)
    if(out.includes(home))around[name]=out.filter(x=>x!==home)
  }
  const sight=intel.sight
  for(const [name,r] of Object.entries(rooms)){
    if(name===home)continue
    const ctrl=r.controller
    sight[name]={tick:now,owned:!!ctrl?.owner,noController:!ctrl}
  }
  const labels=classify(neighbors,around,sight,book,now)
  if(!a.firstSolo&&Object.values(labels).some(r=>r.kind==='solo'))a.firstSolo=now
  intel.labels=labels
  return labels
}
function classify(neighbors,around,sight,book,now){
  const out={}
  for(const key of neighbors){
    const r=book[key]
    if(!r||r.closed||r.seen<0||!around[key]||!sight[key]||sight[key].owned||sight[key].noController)continue
    let known=0,owners=0
    for(const n of around[key]){
      const x=sight[n]
      if(!x||now-x.tick>1200)continue
      known++
      if(x.owned)owners++
    }
    const missing=around[key].length-known
    const hot=now-r.risk<100,trade=now-r.trade<180
    const kind=owners?'shared':missing?'unknown':'solo'
    out[key]={kind,owners,missing,hot,trade}
  }
  return out
}
function target(normal,options,neighbors,labels,edges,book,others,now){
  // Start with the near ring. Then look through each doorway. Resolve
  // the last unknown side of a promising operation before exploring farther.
  const candidates=options.filter(n=>!others.has(n))
  if(!candidates.length)return normal
  const score=n=>{
    const age=now-book[n].seen
    if(neighbors.includes(n)&&book[n].seen<0)return 5000
    if(neighbors.includes(n)&&age>140)return 1350+Math.min(500,age)
    let points=0
    if(age>900)for(const k of neighbors){
      if(labels[k]?.kind==='shared'||!edges[k]?.includes(n))continue
      points+=labels[k]?.missing===1?900:440
    }
    return Math.min(1100,points)+Math.min(350,age/4)
  }
  const best=candidates.sort((a,b)=>score(b)-score(a))[0]
  return score(best)>=480?best:normal
}
function scout(normal,options,neighbors,book,others,now){
  const {labels,edges,audit}=Memory.atlas
  const chosen=target(normal,options,neighbors,labels,edges,book,others,now)
  if(chosen!==normal){
    audit.redirect=(audit.redirect||0)+1
    audit.scout={at:now,from:normal,to:chosen}
  }
  return chosen
}
function priority(b,label,r,now){
  if(!label||!r||r.foreign||r.blocked||r.issue||r.until>now||r.brake>now||
    r.seen==null||now-r.seen>160||label.hot||label.trade||b.d?.contested)return 0
  const recent=r.last&&now-r.last<=240&&r.back>=r.paid
  const solo=label.kind==='solo'
  // In a crowded start prefer the quieter first line with proven receipts.
  // Never reject a positive project solely because competitors are present.
  if(!solo&&!recent)return 0
  const base=solo?300:label.kind==='unknown'?75:35
  const credit=recent?100:0
  return base+credit+Math.min(100,Math.max(0,110-(b.d?.cycle||200)/2))
}
function pick(choose,rows,credits,rooms,now,protectedOrder){
  const original=choose(rows,credits)
  if(!original||protectedOrder||original.reason==='replace'||
     (original.role==='rc'&&original.d&&!original.d.capacity))return original
  const state=Memory.atlas
  if(!state||!rows.some(r=>r.room!==original.room))return original
  const offers=rows.map(b=>({...b,rank:b.rank+priority(b,state.labels[b.room],rooms[b.room],now)}))
  const best=choose(offers,credits)
  if(!best||best.room===original.room)return original
  const a=state.audit
  a.changed=(a.changed||0)+1
  best.atlas=state.labels[best.room]?.kind||'unknown'
  best.alt=original.room
  return best
}
function receipt(a){
  if(!a.atlas)return
  const log=Memory.atlas.audit
  log.paid=(log.paid||0)+1
  log.cost=(log.cost||0)+a.cost
  log[a.atlas]=(log[a.atlas]||0)+1
  log.purchase={at:a.at,from:a.alt,to:a.room,role:a.role,cost:a.cost,reason:a.atlas}
  if(!log.firstPaid)log.firstPaid=a.at
}
module.exports={begin,classify,target,scout,priority,pick,receipt}
