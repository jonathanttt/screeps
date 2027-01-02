'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs')
const oneLine=fs.readFileSync(require.resolve('./market.js'),'utf8').trim().split(/\r?\n/).map(s=>s.trim()).join(' ')
function fixture(overrides={}){
  const calls=[]
  const order=(resourceType,price,roomName,details={})=>({
    resourceType,price,roomName,id:roomName,type:'sell',amount:2000,...details
  })
  const orders=[
    order('energy',.75,'far'),order('energy',1,'near'),
    order('L',1,'far'),order('L',1.1,'near'),
    order('LO',2,'near'),order('LO',.001,'own'),order('LO',.001,'blocked'),
    order('LO',.001,'partial',{amount:299,remainingAmount:10000}),
    order('GH',3,'far'),order('GH',3.1,'near'),
    order('GH2O',4,'near'),order('GH2O',.1,'own'),
    order('XGH2O',5,'near',{amount:300}),order('XGH2O',.1,'far',{amount:299}),
    order('O',1,'near'),order('O',2,'near',{type:'buy'}),order('O',2.1,'far',{type:'buy'})
  ]
  const room={name:'E53N17',controller:{my:true,level:6}}
  const Game={
    rooms:{E53N17:room,E53N16:{name:'E53N16',controller:{my:false}}},
    time:123,shard:{name:'shard3'},gcl:{level:2,progress:10,progressTotal:50.3},
    map:{hasTerminalConnection:(a,b)=>b!=='blocked'},
    market:{credits:10,orders:{own:{}},getAllOrders({resourceType},home){
      calls.push([resourceType,home])
      return orders.filter(x=>x.resourceType===resourceType&&(!overrides.noEnergy||resourceType!=='energy'))
    },calcTransactionCost(n,home,roomName){
      assert.equal(home,'E53N17')
      return Math.ceil(n*(roomName==='far'?.5:.1))
    }}
  }
  return {Game,calls,room,run:()=>vm.runInNewContext(oneLine,{Game})}
}
test('one-line Console expression reads only connected, non-owned, full orders and prices freight at net energy received',()=>{
  const {run,calls}=fixture()
  const x=JSON.parse(run())
  assert.equal(x.freeIfOtherCountCorrect,1)
  assert.equal(x.toNext,41)
  assert.equal(x.terminal,null)
  assert.equal(x.energy.room,'near')
  assert.equal(x.market.energyPerCredit,.9)
  assert.equal(x.market.LO.price,2)
  assert.equal(x.market.LO.fee,30)
  assert.equal(x.market.LO.amount,300)
  assert.equal(x.market.L.credits,330)
  assert.equal(x.market.credits,10)
  assert.equal(x.sellO.room,'near')
  assert.equal(x.buyO.price,1)
  assert.equal(calls.length,7)
  assert(calls.every(x=>x[1]==='E53N17'))
})
test('all WORK boost tiers quote the same 300-unit lot, with whole-order freight and credits',()=>{
  const {market}=JSON.parse(fixture().run())
  for(const [k,price] of [['GH',3.1],['GH2O',4],['XGH2O',5]]){
    assert.equal(market[k].price,price)
    assert.equal(market[k].amount,market.LO.amount)
    assert.equal(market[k].fee,30)
    assert.equal(market[k].credits,price*300)
  }
})
test('no energy benchmark does not invent free shipping or an exchange rate',()=>{
  const {run,room}=fixture({noEnergy:true})
  room.terminal={isActive:()=>true,store:{energy:100,getFreeCapacity:()=>5000},cooldown:7}
  const x=JSON.parse(run())
  assert.equal(x.terminal.cooldown,7)
  assert.equal(x.market.energyPerCredit,null)
  assert.equal(x.ranking,'credits only')
  assert.equal(x.market.L.room,'far')
  assert.equal(x.market.L.fee,150)
})
test('no order queries if launched on another shard',()=>{
  const {Game,run,calls}=fixture()
  Game.shard.name='shard0'
  assert.match(run(),/shard3/)
  assert.equal(calls.length,0)
})
