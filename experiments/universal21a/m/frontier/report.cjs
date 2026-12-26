'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const file=f=>path.join(__dirname,f)
const modes=['home','one','portfolio','reinvest','continuity','reroute','hedge']
function verify(d){
 const entries=Object.values(d.ledger)
 assert.equal(d.engine,'4.4.3')
 assert.equal(d.duration,1500)
 assert.equal(d.trace.length,15)
 assert(d.minBalance>=d.reserve)
 assert.equal(d.received,entries.reduce((n,x)=>n+x.received,0))
 assert.equal(d.cost,entries.reduce((n,x)=>n+x.cost,0))
 assert.equal(d.received-d.cost,d.net)
 assert.equal(d.cost,d.orders.reduce((v,o)=>v+o[2],0))
 assert(d.decisions.every(a=>a[3]>0))
 for(const [i,[t,rec,cost,...r]] of d.trace.entries()){
  assert.equal(t,(i+1)*100)
  assert.equal(rec,r.reduce((s,q)=>s+q,0))
  assert.equal(cost,d.orders.filter(o=>o[0]<=t).reduce((s,o)=>s+o[2],0))
 }
 assert.equal(d.trace.at(-1)[1],d.received)
 if(d.mode==='home')assert(entries.slice(1).every(a=>!a.received&&!a.cost))
 if(d.mode==='one')assert(entries.slice(1).filter(a=>a.cost).length<=1)
}
function compile(){
 const rows=[],cases=[]
 for(const scenario of ['renew','defend']){
  for(const mode of modes){
   const d=JSON.parse(fs.readFileSync(file('data/front-'+scenario+'-'+mode+'.json')))
   assert.equal(d.mode,mode);assert.equal(d.scenario,scenario)
   verify(d)
   const base=cases.find(x=>x.scenario===scenario)||d
   cases.push(d)
   const routes={}
   for(const [name,s] of Object.entries(d.ledger))for(const [k,v] of Object.entries(s))routes[name+'_'+k]=v
   rows.push({scenario,mode,received:d.received,cost:d.cost,net:d.net,deltaHome:d.net-base.net,netRate:d.net/d.duration,
    last500GrossRate:(d.received-d.trace[9][1])/500,minBalance:d.minBalance,...routes})
  }
 }
 const {hash}=require('./extend.cjs')
 assert(cases.every(d=>d.fingerprint===hash(d.mode)))
 for(const d of cases.filter(d=>d.mode==='continuity')){
  const pre=cases.find(x=>x.scenario===d.scenario&&x.mode==='reinvest')
  assert(d.decisions.some(a=>a[2]==='replace'))
  assert.deepEqual(d.orders.slice(0,pre.orders.length),pre.orders)
 }
 fs.mkdirSync(file('../report'),{recursive:true})
 fs.writeFileSync(file('../report/frontier.csv'),[Object.keys(rows[0]).join(','),...rows.map(a=>Object.values(a).join(','))].join('\n')+'\n')
 const maps={...require('../west/terrain.json'),...require('./more.json')}
 const board=Object.fromEntries(Object.entries(maps).map(([k,v])=>[k,{terrain:v.terrain,roads:v.roads,walls:v.walls,containers:v.containers,spawn:v.spawn,storage:v.storage,sources:v.sources}]))
 fs.writeFileSync(file('../report/expansion.html'),fs.readFileSync(file('template.html'),'utf8').replace('/*DATA*/',()=>JSON.stringify({board,rows,cases})))
 console.table(rows.map(({scenario,mode,received,cost,net,deltaHome,minBalance})=>({scenario,mode,received,cost,net,deltaHome,minBalance})))
}
if(require.main===module)compile()
module.exports={verify}
