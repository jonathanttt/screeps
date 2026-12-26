'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {create}=require('./account.cjs')
const C={BODYPART_COST:{move:50,attack:80,carry:50},EVENT_ATTACK:1,
 EVENT_OBJECT_DESTROYED:2,EVENT_TRANSFER:3,EVENT_ATTACK_TYPE_HIT_BACK:5}
const start=()=>create(['A','B','C'],[{room:0},{room:1},{room:2}],1,o=>o.user,C)
const body=types=>types.map(type=>({type}))
const creep=(_id,user,hits=200,energy=0,room='B')=>({
  _id,user,name:_id,type:'creep',hits,room,body:body(['move','attack']),store:{energy}
})
const strike=(objectId,targetId,damage,attackType=0)=>({event:1,objectId,data:{targetId,damage,attackType}})
const death=objectId=>({event:2,objectId,data:{type:'creep'}})
const give=(objectId,targetId,amount)=>({event:3,objectId,data:{targetId,amount,resourceType:'energy'}})
const mem=[{creeps:{a:{role:'raider'}}},{creeps:{b:{v21i:'escort'},c:{role:'rc',v21i:'truck'}}},{}]
test('body costs charged once on observed spawn, roles kept across memory cleanup',()=>{
 const a=creep('a',0),b=creep('b',1),o=start()
 const paid=[a,b].map(x=>({...x,spawning:true}))
 o.step(1,paid,[],mem)
 const f=o.snapshot()
 o.step(2,paid,[],mem)
 o.step(3,[a,b],[],[])
 assert.deepEqual(o.snapshot(),f)
 assert.equal(f.sides[0].raidCost,130)
 assert.equal(f.sides[0].raidCount,1)
 assert.equal(f.sides[1].escortCost,130)
 assert.equal(f.sides[1].escortCount,1)
 assert.equal(f.sides[2].escortCost,0)
 assert.throws(()=>o.step(5,[],[],[]))
})
test('deduplicates focus fire, tracks actual HP loss, return hit and nominal overkill',()=>{
 const a=creep('a',0),b=creep('b',1,100,7),x=creep('x',2),o=start()
 o.step(1,[a,b,x],[],mem)
 const pre=o.snapshot()
 o.step(2,[{...a,hits:170},x],[
    JSON.stringify([strike('a','b',40),strike('x','b',70)]),
    [death('b'),strike('b','a',30,5),strike('a','b',40)]
 ],mem)
 assert.equal(pre.combat[0][1].strikes,0)
 const m=o.snapshot().combat
 assert.deepEqual(m[0][1],{first:2,strikes:2,damage:80,counters:0,removed:1,lethal:1,
   deathEvents:1,lostCost:130,lostCargo:7,hpLoss:100})
 assert.equal(m[2][1].damage,70)
 assert.equal(m[2][1].removed,0)
 assert.equal(m[1][0].counters,1)
 assert.equal(m[1][0].hpLoss,30)
 assert.equal(m[1][0].removed,0)
})
test('damaged survivor, expiration and missing destruction event remain distinct',()=>{
 const o=start(),a=creep('a',0),b=creep('b',1),x=creep('x',1)
 o.step(1,[a,b,x],[],mem)
 o.step(2,[a,b],[[strike('a','b',60),strike('a','x',40),death('x')]],mem)
 const m=o.snapshot().combat[0][1]
 assert.equal(m.damage,100)
 assert.equal(m.removed,1)
 assert.equal(m.hpLoss,40)
 assert.equal(m.lethal,0)
 o.step(3,[a],[[strike('a','b',250)]],mem)
 const end=o.snapshot().combat[0][1]
 assert.equal(end.first,2)
 assert.equal(end.removed,2)
 assert.equal(end.deathEvents,1)
 assert.equal(end.lethal,1)
 assert.equal(end.hpLoss,240)
})
test('C tracks net imported cargo and only the first attributed home transfer',()=>{
 const o=start()
 const car=(energy,room='B')=>({...creep('c',1,200,energy,room),body:body(['move','carry'])})
 o.step(1,[{...car(0),spawning:true}],[],mem)
 o.step(2,[car(5)],[],mem)
 o.step(3,[car(5,'A')],[],mem)
 o.step(4,[car(50,'A')],[],mem)
 o.step(5,[car(50)],[],mem)
 o.step(6,[car(25)],[[give('c','building',25)]],mem)
 assert.equal(o.snapshot().sides[1].truckDelivered,20)
 o.step(7,[car(0)],[[give('c','building',25)]],mem)
 o.step(8,[car(0)],[[give('building','c',45),give('c','building',45)]],mem)
 const s=o.snapshot().sides[1]
 assert.equal(s.truckCost,100)
 assert.equal(s.truckCount,1)
 assert.equal(s.truckReturned,45)
 assert.equal(s.truckDelivered,45)
})
test('autosave separates live job loss from injury, spawning and missing combat functions',()=>{
 const {inspect}=require('./disable.cjs')
 const user='owned',tick=19800
 const unit=(hp,types=['work','carry','move'])=>({
   type:'creep',user,hits:hp,hitsMax:types.length*100,ageTime:tick+200,
   body:types.map((type,i)=>({type,hits:Math.min(100,Math.max(0,hp-100*(types.length-1-i)))}))
 })
 const list=[unit(40),unit(110),unit(300),unit(50,['attack','move']),unit(0),
   {...unit(50),spawning:true},unit(30,['carry','claim']),{type:'road'}]
 const sides=inspect(list,new Map([[user,1]]),tick)
 assert.deepEqual(sides[1],{economic:4,injured:3,disabled:2,moveOnly:1,critical:2,remaining:400})
 assert.equal(sides[2].economic,0)
})
