'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {quote,price}=require('./charter-policy.js')
const lane=(id='a',more={})=>({id,cycle:100,steps:34,workers:[{ttl:1100,power:3}],
  cars:[{ttl:900,power:800}],regen:145,second:true,pairs:7,reliability:.88,...more})
test('one shared 650 payment can fund two lines that each fail alone',()=>{
  const a=lane(),b=lane('b')
  assert(!quote([a],50,0,2500))
  const q=quote([a,b],50,0,2500)
  assert.equal(q.role,'rv')
  assert.equal(q.sources,2)
  assert.equal(q.gain,490)
  assert.equal(q.paid,650+2*(350+400))
  assert(!quote([a,b],50,0,649))
  assert(!quote([a,b],50,0,1350))
  assert(!quote([a,b],121,0,2500))
})
test('no phantom credit on expiry, slow routes or a refill missed in transit',()=>{
  const dead=lane('a',{workers:[{ttl:98,power:3}]})
  assert(!quote([dead,lane('b')],50,0,2500))
  assert(!quote([lane('a',{cars:[{ttl:147,power:800}]})],50,0,2500))
  assert(!price(lane('a',{cycle:211}),56,590,true))
  const full=lane('x',{workers:[{ttl:900,power:5}],cars:[{ttl:900,power:1000}]})
  assert(quote([full],50,0,650))
  assert(!quote([{...full,regen:54}],50,0,650))
  assert(!quote([full],50,500,3000))
  assert.equal(quote([lane()],50,500,3000).role,'rm')
  assert.equal(quote([{...full,cars:lane().cars}],50,500,3000).role,'rc')
})
test('live offer requires own access, renewed observations, defense and prior receipts',()=>{
  const m={}
  new Function('module','Game','WORK','CARRY','MOVE','CLAIM',require('node:fs').readFileSync(
    require.resolve('./charter-policy.js'),'utf8'))(m,{getObjectById:()=>({ticksToRegeneration:145})},'work','carry','move','claim')
  const unit=(role,n)=>({memory:{role},ticksToLive:900,getActiveBodyparts:()=>n})
  const line=id=>({d:{work:3,capacity:800,cycle:100,trucks:3},source:{id,cost:34,second:[1,2]},crew:[unit('rc',16),unit('rm',3)]})
  const info={ctrl:{cost:50},paid:1100,last:980,seen:1000,back:5000}
  const ctx={name:'X',now:1000,room:{controller:{}},team:[],info,power:0,guard:0,all:[line('a'),line('b')],credits:2500,capacity:700}
  function get(more={}){const bids=[];m.exports.offer({...ctx,...more,bids});return bids}
  assert.equal(get()[0].charge,650)
  for(const bad of [{foreign:true},{back:500},{seen:999},{last:340},{brake:1200},{reserved:2}]){
    assert.equal(get({info:{...info,...bad}}).length,0)
  }
  assert(!get({power:2}).length)
  assert(!get({team:[{memory:{role:'rv'},spawning:true}]}).length)
})
test('count confirmed reservation events only for the correct charter unit',()=>{
  const watch=require('./charter.cjs').observer({seat:1})
  const result={limit:2},ctx={result,all:[{type:'creep',spawning:true,_id:'r',name:'reserve'}],
    owner:()=>1,logs:[],C:{EVENT_RESERVE_CONTROLLER:9},mem:[{},{creeps:{reserve:{role:'rv',charter:{},target:'R'}}}]}
  watch({...ctx,tick:1})
  watch({...ctx,tick:2,all:[],logs:[JSON.stringify([{objectId:'other',event:9},{objectId:'r',event:9}])]})
  assert.equal(result.charter.actions,1)
  assert.equal(result.charter.missions[0].first,2)
})
test('unchanged home policy, four seats locked to their previous opponents',()=>{
  const {build}=require('./pursuit.cjs')
  const {r,job}=build(3,'Charter')
  const before=build(3,'Tempo')
  const seat=job.seat,base=before.r.modules[seat],m=r.modules[seat]
  assert.deepEqual(Object.keys(m).filter(k=>m[k]!==base[k]).sort(),['charter','he_u18remote','u18remote'])
  for(const i of job.roles.slice(0,3))assert.deepEqual(before.r.modules[i],r.modules[i])
  for(const k of require('./pursuit-Charter-lock.json'))
    require('./greed-report.cjs').paired(require('./pursuit-Tempo-lock.json').find(j=>j.index===k.index),k)
  assert.deepEqual(job,require('./pursuit-Charter-lock.json').find(j=>j.index===3))
})
