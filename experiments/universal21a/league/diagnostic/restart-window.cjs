'use strict'
// Assign costs to the destination at birth and receipts to the room of the
// source at delivery. A role can migrate, so these are NOT per-unit profits.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {validate}=require('../four/publish.cjs'),{read}=require('../engine/score.cjs')
const {file}=require('./pursuit.cjs'),{sample}=require('./reach-report.cjs')
const fields=['rm','rc','rv'],life=1500
const sum=(xs,f)=>xs.reduce((s,x)=>s+f(x),0)
function ledger({orders,arrivals,credits}){
  const names=new Map(),paid=new Set(),rows=new Map()
  function room(name){
    assert(name)
    if(!rows.has(name))rows.set(name,{name,bills:[],receipts:[],entries:[],reallocated:0})
    return rows.get(name)
  }
  function locate(line,target){
    if(!line)return
    assert(!names.has(line)||names.get(line)===target)
    names.set(line,target)
  }
  for(const o of orders)if(fields.includes(o.role)){
    locate(o.line,o.target)
    if(o.line)paid.add(o.line)
    room(o.target).bills.push([o.tick,o.cost])
  }
  for(const [t,target,line] of arrivals){
    locate(line,target)
    room(target).entries.push(t)
  }
  for(const [t,line,e] of credits){
    const r=room(names.get(line))
    r.receipts.push([t,e])
    if(!paid.has(line))r.reallocated+=e
  }
  return [...rows.values()]
}
const total=(events,start,end)=>sum(events,([t,x])=>t>=start&&t<end?x:0)
function assess(r,horizon,rooms=[r]){
  const {name,bills,receipts,entries,reallocated}=r
  const windows=[]
  // A repeat investment after a complete creep lifetime with no income.
  // Observe one lifetime from the new bid. Never reuse its follow-up.
  let next=0
  for(const [t] of bills){
    if(t<next||t-bills[0][0]<life||total(receipts,t-life,t)>0)continue
    const end=Math.min(t+life,horizon+1)
    const prior=total(receipts,1,t)-total(bills,1,t)
    const alternative=rooms.some(o=>o!==r&&total(o.receipts,t-300,t)>0)
    windows.push({t,prior,alternative,full:end===t+life,spent:total(bills,t,end),credit:total(receipts,t,end),
      arrivals:entries.filter(n=>n>=t&&n<end).length})
    next=end
  }
  const end=horizon+1
  return {name,spent:total(bills,1,end),credit:total(receipts,1,end),reallocated,entries:entries.length,windows}
}
function audit(j){
  const d=validate(j,read(file(j.id)),true)
  assert.deepEqual(d.players.map(p=>p.hash),j.hashes)
  const p=d.pursuit,raw=ledger(p),rooms=raw.map(r=>assess(r,j.ticks,raw)).sort((a,b)=>b.credit-a.credit)
  const self=sample(d,j.seat,j.ticks)
  const edge=self.score-Math.max(...d.players.map((_,i)=>i===j.seat?-Infinity:sample(d,i,j.ticks).score))
  const spent=sum(rooms,r=>r.spent),credit=sum(rooms,r=>r.credit)
  assert.equal(credit,sum(p.credits,c=>c[2]))
  assert.equal(spent,sum(p.orders,o=>fields.includes(o.role)?o.cost:0))
  assert.equal(sum(p.orders,o=>o.cost),self.spawn)
  return {index:j.index,seed:j.seed,home:j.home,version:j.variant,edge,spent,credit,delivered:self.delivered,rooms}
}
function stats(games,filter=()=>true){
  const w=games.flatMap(g=>g.rooms.flatMap(r=>r.windows)).filter(filter),a=w.filter(x=>x.full)
  const short=a.filter(x=>x.credit<x.spent)
  return {games:games.length,field:sum(games,g=>g.spent),partial:w.length-a.length,full:a.length,
    zero:a.filter(x=>!x.credit).length,under:short.length,spent:sum(a,x=>x.spent),credit:sum(a,x=>x.credit),
    shortfall:sum(short,x=>x.spent-x.credit)}
}
function report(variants,partial){
  const jobs=variants.flatMap(v=>require('./pursuit-'+v+'-lock.json'))
  const rows=jobs.filter(j=>!partial||fs.existsSync(file(j.id))).map(audit)
  return {all:stats(rows),dry:stats(rows,x=>x.prior<0&&x.alternative),
    covered:stats(rows,x=>x.prior>=0&&x.alternative),alone:stats(rows,x=>!x.alternative),losses:stats(rows.filter(g=>g.edge<0)),wins:stats(rows.filter(g=>g.edge>0)),rows}
}
if(require.main===module){
  const clear=process.argv.includes('--clear'),partial=process.argv.includes('--partial')
  const out=report(clear?['Clear']:['Long','Greed'],partial)
  console.table({all:out.all,dry:out.dry,covered:out.covered,alone:out.alone})
  for(const g of out.rows)console.log(g.version,g.index,g.edge,g.rooms.length,stats([g]).shortfall)
  if(!partial)fs.writeFileSync(path.join(__dirname,clear?'restart-clear.json':'restart-window.json'),JSON.stringify(out)+'\n')
}
module.exports={ledger,assess,audit,stats,report}
