'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {open,update,choose}=require('./margin-policy.js')
const {screen,report}=require('./return-screen.cjs')
test('coverage is a funding signal, not a claim that the mine itself loses money',()=>{
  assert.deepEqual(screen(5500,5000,1000),{direct:500,all:-500,flag:'combined'})
  assert.equal(screen(4999,5000,0).flag,'field')
  assert.equal(screen(6000,5000,1000).flag,'covered')
  const {games,rows}=require('./return-screen.json')
  assert.deepEqual(report(games),rows)
  assert.equal(games.length,16)
  const critical=games.filter(g=>g.stages.find(s=>s.t===8000).seen.all<0)
  assert.equal(critical.length,6)
  assert(critical.every(g=>g.result.score<0&&g.stages.find(s=>s.t===8000).real.direct>0))
})
test('orders never submitted to the engine do not count, spawning and receipts are charged once',()=>{
  const s=open(),cost={ranged:150,move:50},orders=[{name:'front',spawning:true,memory:{role:'intercept'},body:[{type:'ranged'},{type:'move'}]}]
  for(let t=1;t<=8000;t++)update(s,t,orders,{a:{total:150}},cost)
  assert.equal(s.army,200)
  assert.equal(s.credit,150)
  assert.equal(s.tight,false)
  update(s,8001,[],{},cost)
  assert.equal(s.first,-50)
  assert.equal(s.tight,true)
  for(let t=8002;t<=8501;t++)update(s,t,[],{a:{total:799}},cost)
  assert.equal(s.tight,true)
  for(let t=8502;t<=9001;t++)update(s,t,[],{a:{total:800}},cost)
  assert.equal(s.tight,false)
  assert.equal(s.ticks,1000)
  assert.equal(s.switches,2)
  assert.equal(update(open(),8001,[],{},cost).missing,true)
})
test('specialist filter cannot create a new mission or block an ordinary escort',()=>{
  global.Memory={margin:open()}
  assert.equal(choose('R'),'R')
  Memory.margin.tight=true
  assert.equal(choose(null),null)
  const {job,r}=require('./pursuit.cjs').build(3,'Clear')
  const original=r.modules[job.seat]
  const m=require('./margin-build.cjs').apply(original)
  assert.deepEqual(Object.keys(m).filter(k=>m[k]!==original[k]).sort(),['contest','iCampaign','margin','press'])
  const mod={}
  require('node:vm').runInNewContext(m.margin,{module:mod,Memory,require:()=>({pick:()=>null})})
  assert.equal(mod.exports.choose('R'),null)
  assert.equal(Memory.margin.skips,1)
})
test('reconstruct the live balance at the exact decision tick on all 16 historical runs',()=>{
  const games=require('./return-screen.json').games
  const {read}=require('../engine/score.cjs'),{file}=require('./pursuit.cjs')
  for(const g of games){
    const job=require('./pursuit-'+g.variant+'-lock.json').find(x=>x.index===g.index)
    const {orders,credits}=read(file(job.id)).pursuit
    const state=open(),receipts={},cost={}
    let i=0,j=0
    for(let t=1;t<=8001;t++){
      const own=[]
      while(orders[i]?.tick<t){
        const order=orders[i++]
        cost[order.cost]=order.cost
        own.push({spawning:true,name:'unit'+i,memory:order,body:[{type:order.cost}]})
      }
      while(credits[j]?.[0]<t){
        const [,id,n]=credits[j++]
        ;(receipts[id]||={total:0}).total+=n
      }
      update(state,t,own,receipts,cost)
    }
    assert.equal(state.first,g.stages.find(s=>s.t===8000).seen.all)
  }
})
test('opening lead belongs to the baseline, including a late reversal',()=>{
  const {split}=require('./margin-report.cjs')
  const g=(a,b)=>({stages:[8000,20000].map((t,i)=>({t,score:i?b:a,up:0,net:0,loss:0,army:0,field:0,delivered:0,press:0}))})
  const r=split(g(50,100),g(80,110))
  assert.equal(r.opening.score,30)
  assert.equal(r.delta.score,10)
  assert.equal(r.later.score,-20)
  assert.throws(()=>split({stages:[]},g(1,2)))
})
