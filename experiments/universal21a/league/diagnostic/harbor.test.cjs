'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const h=require('./harbor.cjs'),{credit,opening,inspect}=require('./harbor-policy.js')
test('use only observed returns from the selected line, including a bucket boundary',()=>{
  const book={}
  credit(book,'mine',200,590,false)
  credit(book,'other',400,603,true)
  credit(book,'mine',100,600,true)
  const q={policy:'hold',reason:'route',now:601,info:{path:['a','b']},rooms:{b:{seen:601}},receipts:book.mine}
  assert.equal(opening(q),'route')
  assert.equal(opening({...q,now:900,rooms:{b:{seen:900}}}),'cold')
  assert.equal(opening({...q,now:901,rooms:{b:{seen:901}}}),'cold')
  credit(book,'mine',150,1201,true)
  assert.equal(book.mine.prior,0)
  assert.equal(book.mine.total,450)
  assert.equal(book.mine.tagged,250)
  assert.equal(opening({...q,now:1202,rooms:{b:{seen:1202}}}),'cold')
})
test('a route alarm is never a blanket permission to spawn',()=>{
  const rooms={b:{seen:510},c:{seen:510}}
  const q={policy:'hold',reason:'route',now:510,info:{path:['a','b','c']},rooms,
    receipts:{slot:1,prior:20,flow:310,last:480}}
  assert.equal(opening(q),'route')
  assert.equal(opening({...q,policy:'open'}),'open')
  for(const reason of ['cooldown','loss','protected','cash','restart','attack'])assert.equal(opening({...q,reason}),'policy')
  assert.equal(opening({...q,policy:'recall'}),'policy')
  assert.equal(opening({...q,contested:true}),'unsafe')
  for(const room of ['b','c'])for(const field of [{seen:509},{foreign:true},{threat:1},{issue:true},{blocked:true}]){
    assert.equal(opening({...q,rooms:{...rooms,[room]:{seen:510,...field}}}),'unsafe')
  }
  assert.equal(opening({...q,receipts:null}),'cold')
})
test('require positive replacement value, local work and a safe operating mine',()=>{
  const car=ttl=>({memory:{role:'rc'},ticksToLive:ttl})
  const q={policy:'hold',reason:'route',now:510,info:{path:['a','b'],back:2300,paid:2050},rooms:{b:{seen:510}},
    d:{id:'source',cycle:160,work:5},cap:700,crew:[car(152),car(149)],plan:{gain:300},
    local:true,reach:true,ready:true,rate:5,proven:true,miners:1,receipts:{slot:1,prior:0,flow:310,last:499}}
  assert.equal(inspect(q).stage,'route')
  assert.equal(inspect({...q,crew:[car(152)]}),null)
  for(const [p,stage] of [[{risk:true},'risk'],[{hold:true},'home'],[{reach:false},'reach'],
    [{plan:undefined},'price'],[{proven:false},'profit'],[{miners:0},'mine'],[{ready:false},'home']]){
    assert.equal(inspect({...q,...p}).stage,stage)
  }
})
test('track a paid route order once and count delivery on the line actually served',()=>{
  const record=h.tracker(0)
  const m={v13eStatus:{},creeps:{a:{harbor:true,line:'one',target:'b'}},v13e:{outposts:{harbor:{}}}}
  const c={name:'a',type:'creep',_id:'a',spawning:true,body:Array(6),room:'a'}
  const result={players:[{room:0}],rooms:['a'],limit:50}
  const step=tick=>{
    const switchI={league:[{}]}
    record({tick,mem:[m],switchI,result,all:[c],owner:()=>0})
    return switchI.league[0].harbor
  }
  m.v13eStatus.remote={tick:1,selected:'one',advanceAttempt:300,checks:[{line:'one',room:'b',stage:'route',ttl:30,bid:true}]}
  step(1);step(2)
  c.spawning=false
  c.room='b';step(20)
  m.creeps.a.line='two';c.room='a';c.store={energy:100};step(32)
  credit(m.v13e.outposts.harbor,'two',100,33,true)
  const a=step(50)
  assert.deepEqual([a.started,a.paid,a.returns,a.tagged,a.attempt],[1,300,1,100,1])
  assert.deepEqual(result.harbor.map(r=>[r.line,r.paid,r.tagged]),[['one',300,0],['two',0,100]])
})
test('the original three competitors retain their maps, code and seats',()=>{
  assert.deepEqual(h.plan(),require('./harbor-lock.json'))
  assert.deepEqual(require('./succession.cjs').plan(),require('./succession-lock.json'))
  const m=h.roster().Harbor.m
  for(const k of ['u18remote','he_u18remote','harbor'])assert.doesNotThrow(()=>new Function(m[k]))
})
test('same-window comparison distinguishes first sampled bid and actual spawn from earlier divergence',()=>{
  const {compare}=require('./harbor-review.cjs')
  const make=(tick,harvest,bid=0)=>({tick,scores:[{harvest,remoteHarvest:0,upgrades:0}],
    flow:[{delivered:0}],cost:[{spawn:0,remoteCars:0}],
    switchI:{league:[{harbor:{...Object.fromEntries(h.stages.map(s=>[s,0])),bid,selected:bid,started:bid,first:bid?99:null},
      succession:{offered:bid,advanced:bid}}]}})
  const original=[make(1,0),make(50,7),make(100,10)]
  const replay=[make(1,0),make(50,8),make(100,13,1)]
  const window={from:50,to:100,renew:{offered:0}}
  const a=compare(original,replay,0,window)
  assert.equal(a.firstDiff,50)
  assert.equal(a.before,true)
  assert.equal(a.firstBid,100)
  assert.equal(a.firstSpawn,99)
  assert.equal(a.offered,1)
  assert.equal(a.original,0)
  replay[1]=make(50,7)
  assert.equal(compare(original,replay,0,window).before,false)
})
