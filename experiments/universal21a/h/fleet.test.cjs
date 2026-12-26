'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const {create,classify}=require('./fleet.cjs')

function sample(){
 const line={miners:1,capacity:350,goal:1075,trucks:1,work:3,ground:0,cycle:215}
 const v={outposts:{rooms:{W2N2:{seen:500}}}}
 const h={m:2,c:4,u:2,work:10}
 const s={tick:700,capacity:800,energy:750,remote:{policy:'open',ready:true,target:'W2N2',fleetD:[line]},budget:{}}
 return {line,s,v,h}
}

test('compiled F asks for a first vehicle at two healthy miners but not reinforcements',()=>{
 const game=require('../f/match.cjs').match(673934,2,'F')
 const f=game.modules[game.candidate]
 assert.match(f.u16scale,/l\.work<\(cap>=650\?5:6\)/)
 assert.match(f.u16scale,/const w=cap>=650\?5:cap>=550\?4:3/)
 const fn=f.u18remote.match(/function ordersD[\s\S]*?\n\}/)[0]
 const order=vm.runInNewContext('('+fn+')',{WORK:'work',CARRY:'carry',MOVE:'move'})
 const {line,s,h}=sample()
 const source={id:'a',second:[2,3]}
 const request=m=>order(s.capacity,[{source,d:line}],r=>r==='m'?m:h[r])
 assert.equal(request(2),undefined)
 const [role,body,id]=request(3)
 assert.equal(role,'rc')
 assert.equal(id,'a')
 assert.equal(body.length,14)
 line.capacity=0
 line.trucks=0
 assert.equal(request(2)[0],'rc')
 line.capacity=line.goal
 line.trucks=4
 assert.equal(request(2),undefined)
 assert.equal(request(3)[0],'rm')
})

test('eligibility, prior commitments, spawn funding and payback stay distinct',()=>{
 const {s,v,h}=sample()
 const why=(busy=false,visible=true)=>classify(s,v,h,busy,visible)
 assert.equal(why().reason,'miners')
 assert.equal(why().sole,true)
 assert.equal(why(true).reason,'busy')
 assert.equal(why(false,false).reason,'path')
 s.remote.policy='hold'
 assert.equal(why().reason,'hold')
 s.remote.policy='open'
 s.remote.ready=false
 assert.equal(why().reason,'ready')
 s.remote.ready=true
 h.u=0
 assert.equal(why().reason,'upgraders')
 h.u=1;h.c=1
 assert.equal(why().reason,'carriers')
 h.c=2
 s.budget.remote='rm'
 assert.equal(why().reason,'otherOrder')
 s.budget.remote='rc'
 s.energy=600
 assert.equal(why().reason,'energy')
 s.energy=800
 s.budget.blocked=true
 assert.equal(why().reason,'payback')
 s.budget.blocked=false
 s.budget.winner='m'
 assert.equal(why().reason,'home')
 s.remote.spawned='rc'
 assert.equal(why().reason,'added')
})

test('zero capacity, absent miner, truck cap and satisfied line are not reinforcement gaps',()=>{
 const {s,v,h,line}=sample()
 for(const override of [{capacity:0},{miners:0},{trucks:7},{capacity:line.goal}]){
   s.remote.fleetD=[{...line,...override}]
   assert.equal(classify(s,v,h,false,true).short,false)
 }
 s.remote.fleetD=[{...line,capacity:3000},line]
 const d=classify(s,v,h,false,true)
 assert.equal(d.short,true)
 assert.equal(d.capacity,3350)
 assert.equal(d.goal,2150)
})

test('previous frame drives eligibility, and late window counters are independent of sampling',()=>{
 const {s,v}=sample()
 const mem={v13eStatus:s,v13e:v,creeps:{}}
 const crew=['m','m','c','c','u','rc'].map((role,i)=>{
   const name='v13e-'+i
   mem.creeps[name]={role,remote:role==='rc',v13e:true}
   return {_id:i,name,type:'creep',room:i===5?'W2N2':'W1N2',body:Array(role==='m'?5:0).fill({type:'work'})}
 })
 const diag=create(['W1N2'],[{room:0}],0,()=>0,{WORK:'work',CREEP_LIFE_TIME:1500})
 const before=JSON.stringify(mem)
 const first=diag.step(1,crew,mem)
 assert.equal(first.m,0)
 const busy=[...crew,{_id:6,name:'other',type:'creep',room:'W1N2',spawning:true,body:[]}]
 const second=diag.step(2,busy,mem)
 assert.equal(second.reason,'miners')
 assert.equal(second.work,10)
 assert.equal(diag.step(3,crew,mem).reason,'busy')
 for(let t=4;t<=12001;t++)diag.step(t,crew,mem)
 assert.equal(JSON.stringify(mem),before)
 const {total,late,at10k,segments}=diag.snapshot()
 assert.equal(total.ticks,12001)
 assert.equal(late.ticks,3000)
 assert.equal(segments.length,13)
 assert.equal(total.fullWork,1354)
 assert.equal(at10k.m,0)
 assert.equal(total.short,Object.values(total.reasons).reduce((n,k)=>n+k,0))
 assert.throws(()=>diag.step(12003,crew,mem))
})
