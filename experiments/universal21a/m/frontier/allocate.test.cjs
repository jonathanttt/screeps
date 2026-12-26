'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {allocate,offers,body,cost}=require('./allocate.js')
const option=(key,net,cost,ticks)=>({key,net,cost,ticks})
test('Two affordable routes can beat the largest profitable route',()=>{
 const p=allocate([option('big',900,1200,64),option('a',510,600,31),option('b',550,600,31)],1200,64)
 assert.equal(p.net,1060)
 assert.equal(allocate([option('a',510,600,31),option('b',550,600,31)],1200,61).net,550)
})
test('No duplicate income from alternative approaches to the same source',()=>{
 assert.equal(allocate([option('same',100,3,1),option('same',110,2,1),option('loss',-1,0,0)],10,10).net,110)
})
test('Exact optimizer compared with brute force on 100 small portfolios',()=>{
 let seed=9134
 const random=n=>(seed=seed*16807%2147483647)%n
 for(let n=0;n<100;n++){
  const a=Array.from({length:9},()=>option('r'+random(5),random(20)-4,random(10),random(7)))
  let best=0
  for(let bits=1;bits<1<<a.length;bits++){
   const group=a.filter((_,j)=>bits>>j&1)
   if(new Set(group.map(o=>o.key)).size!==group.length)continue
   const sum=k=>group.reduce((t,x)=>t+x[k],0)
   if(sum('cost')<=15&&sum('ticks')<=11)best=Math.max(best,sum('net'))
  }
  assert.equal(allocate(a,15,11).net,best)
 }
})
test('No room-name preference. Unsupported, inaccessible and too-late investments are skipped',()=>{
 const line={key:'unknown',distance:30,stock:2000,carts:0,rate:0,active:false,remaining:186,renew:3}
 const list=offers(line,1,1500)
 assert(list.some(x=>x.roles.includes('cut')&&x.roles.includes('claim')))
 assert(list.some(x=>x.kind==='collect'&&x.net>0))
 assert.deepEqual(offers({...line,blocked:true},1,1500),[])
 assert.deepEqual(offers({...line,distance:Infinity},1,1500),[])
 assert.equal(allocate(offers(line,1440,1500),3000,500).net,0)
 for(const x of list){
  assert.equal(x.cost,x.roles.reduce((n,k)=>n+cost(k),0))
  assert.equal(x.ticks,x.roles.reduce((n,k)=>n+body(k).length*3,0))
  assert(x.roles.every(k=>cost(k)<=700))
 }
})
test('Saturated haulers, empty stock and no production create no transport margin',()=>{
 const north={key:'n',active:true,distance:21,stock:0,rate:5,carts:4}
 assert.equal(allocate(offers(north,1,1500),3000,500).net,0)
 assert.equal(allocate(offers({...north,carts:0,rate:0},1,1500),3000,500).net,0)
})
