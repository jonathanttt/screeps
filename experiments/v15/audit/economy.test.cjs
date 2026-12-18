'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {ledger,report}=require('./economy.cjs')
const base={bank:300,stored:0,carried:0,harvested:0,remoteHarvest:0,returned:0,upgrades:0,spent:0,build:0,repair:0}
test('count harvest once, allow negative residuals and changing inventory',()=>{
  const end={...base,bank:100,harvested:400,remoteHarvest:150,returned:130,upgrades:201,spent:350,build:40,repair:10}
  assert.deepEqual(ledger(null,end),{home:250,remote:150,returned:130,up:201,spawn:350,build:40,repair:10,stockChange:-200,residual:-1})
  assert.equal(ledger(end,{...end,returned:145,warehouse:30,harvested:430}).residual,0)
})
test('sample individual piles and count full intervals without progress',()=>{
  const r={seed:1,players:[{room:0,target:1,milestones:{rcl4:100}}],controllers:[[3,3]],coords:[[[1,1],[1,2]]],
    frames:[50,100,150].map(t=>({tick:t,scores:[{...base,upgrades:t===150?25:0}],rooms:[
      {dots:[[3,3,3,25,1]],piles:[[1,1,1001],[1,2,999],[8,8,1]]},{piles:[[2,2,1500]]}]}))}
  const m=report(r,0,150,50,'v','test')
  assert.equal(m.longestGap,50);assert.equal(m.idleWithPileSamples,1)
  assert.equal(m.mineDecayRate,3);assert.equal(m.otherHomeDecayRate,1);assert.equal(m.externalDecayRate,2)
  assert.equal(m.avgMineGround,2000);assert.equal(m.emptyPct,null)
  assert.equal(m.under30000,0)
})
