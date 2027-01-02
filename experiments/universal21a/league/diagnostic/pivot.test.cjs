'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {ledger,assess,stats}=require('./restart-window.cjs')
const {select,confirm}=require('./pivot-policy.js')
const {verify}=require('./pivot-report.cjs')
const choose=(bids,cap)=>bids.find(o=>o.gain>0&&o.charge<=cap)
const cold={room:'X',charge:300,role:'rm',gain:90}
const live={room:'Y',line:'L',charge:200,role:'rc',gain:30}
const state=()=>{
  const s={rooms:{X:{back:80,last:300},Y:{back:400,last:1800}}}
  confirm(s,{at:300,room:'X',role:'rc',cost:400})
  return s
}
test('room reassignment is not charged a duplicate unit',()=>{
  const r=ledger({orders:[{tick:1,target:'X',role:'rc',cost:300,line:'A'}],
    credits:[[3,'B',125]],arrivals:[[2,'Y','B',0]]})
  assert.equal(r[1].reallocated,125)
  assert.equal(r[1].bills.length,0)
  assert.throws(()=>ledger({orders:[],credits:[[2,'? ',10]],arrivals:[]}))
})
test('no look-ahead, overlapping repeats or clipped endings counted as complete',()=>{
  const r={name:'X',bills:[[1,50],[1501,300],[1503,100],[3001,500]],receipts:[[3001,5]],entries:[1501]}
  const alt={receipts:[[1501,82]]}
  const d=assess(r,3300,[r,alt])
  assert.equal(d.windows.length,2)
  assert.deepEqual(d.windows[0],{t:1501,prior:-50,alternative:false,full:true,spent:400,credit:0,arrivals:1})
  assert.equal(d.windows[1].full,false)
  assert.equal(stats([{rooms:[d],spent:950}]).spent,400)
})
test('only divert an unprofitable dry retry when another bid can actually be funded',()=>{
  const s=state(),go=(b=live,t=1801,e=300)=>select(choose,[cold,b],500,s,t,e)
  for(const b of [{...live,gain:0},{...live,charge:550},{...live,room:'X'}])assert.equal(go(b),cold)
  assert.equal(go(live,1800),cold)
  assert.equal(go(live,2101),cold)
  assert.equal(go(live,1801,199),cold)
  for(const x of [{restore:true},{reason:'advance'}]){
    const a={...cold,...x}
    assert.equal(select(choose,[a,live],500,s,1801,300),a)
  }
  assert.equal(go(),live)
  assert.equal(s.pivot.paid.length,0)
  s.rooms.X.back=400
  assert.equal(go(),cold)
})
test('never credit a selected alternative without the matching actual birth',()=>{
  const s=state()
  select(choose,[cold,live],500,s,1801,300)
  confirm(s,{...live,role:'scout',at:1801,cost:50})
  assert.equal(s.pivot.paid.length,0)
  confirm(s,{...live,at:1801,cost:200})
  assert.throws(()=>verify(s.pivot,[],2000))
  assert.equal(verify(s.pivot,[{...live,target:'Y',tick:1801,cost:200}],2000),200)
})
