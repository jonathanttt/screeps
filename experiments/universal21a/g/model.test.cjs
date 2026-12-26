'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {value,delta,series,sensitivity,aggregate,validate,analyze}=require('./model.cjs')
const blank={liquid:0,upgrade:0,units:0,industry:0,defense:0,rate:0}
test('grid matches exact linear bounds and independent variance shares',()=>{
 const d={...blank,liquid:10,upgrade:-10,rate:0.005}
 const a=sensitivity(d)
 assert.equal(a.min,-5)
 assert.equal(a.max,25)
 assert.equal(a.n,6125)
 assert.equal(a.ties,375)
 assert.equal(a.losses,375)
 assert.equal(a.roots.upgrade,1)
 assert.equal(a.roots.units,null)
 assert.equal(a.shares.upgrade,0.5)
 assert.equal(a.shares.rate,0.5)
 assert.equal(sensitivity(blank).ties,6125)
 assert.equal(sensitivity({...blank,liquid:1}).wins,6125)
 assert.equal(a.wins,sensitivity(delta(blank,d)).losses)
})
test('stock transfers and already booked costs are not another revenue or expense',()=>{
 const x={...blank,liquid:300,industry:100,units:200,defense:100,spawn:500,build:100,upgrade:150,returned:1000}
 assert.equal(value(x),650)
 assert.equal(value(delta(x,{...x,spawn:1,returned:0})),0)
})
const trend=(liquid,upgrade)=>series(Array.from({length:49},(_,i)=>({
 ...blank,tick:250*i,liquid:300+liquid*i,upgrade:upgrade*i
})))
test('validation scores only future windows and excludes actual ties',()=>{
 const r={F:trend(7,1),E:trend(0,5)}
 assert.deepEqual(validate([r],'F','E'),{n:6,hit:6,baselineHit:0,actualTies:0})
 assert.equal(validate([r],'F','F').actualTies,6)
 assert.equal(r.F[0].rate,0)
 const f=series(r.F.map((p,j)=>j<=12?p:{...p,liquid:p.liquid+450}))
 assert.equal(f[12].rate,8/250)
 assert.equal(f[13].rate,8/250+450/3000)
 assert.equal(f[25].rate,8/250)
})
test('rate is summed over games, forecasts compare players within each game',()=>{
 const F=trend(7,1),E=trend(0,5),r={E,F,VE:E,VF:F,HE:F,HF:E}
 assert.equal(aggregate([F,F,F])[0].liquid,900)
 const a=analyze([r,r,r],[1,2,3])
 assert.equal(a.validation.FE.hit,18)
 assert.equal(a.sensitivity.FV.ties,6125)
 assert.equal(a.sensitivity.FE.maps[0].omit,2*48*3)
 assert.equal(a.series.F.at(-1).rate,24/250)
})
