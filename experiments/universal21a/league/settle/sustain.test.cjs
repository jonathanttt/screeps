'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {assess}=require('./sustain.cjs')
function setup(){
  const frames=Array.from({length:16},(_,i)=>({tick:6500+i*100,progress:15000,level:2,live:[],cash:3000,upgrades:i*1500,
    south:i*600,southUp:i*400,localUnits:[['drill'],['truck'],['use']],townSpend:i>=5?850:0}))
  return [{plan:{mode:'remote'},limit:8000,frames}, {plan:{mode:'town'},limit:8000,
    first:{built:4550},orders:[[6800,'truck',null,300],[6900,'drill',null,250],[7000,'use',null,300]],frames}]
}
test('local renewal requires positive harvest, productive work and no departing expedition',()=>{
  const [r,t]=setup()
  assert.equal(assess(r,t).evidence,true)
  t.frames[0].live.push([1])
  assert.equal(assess(r,t).evidence,false)
  t.frames[0].live=[]
  t.frames.at(-1).south=0
  assert.equal(assess(r,t).evidence,false)
})
test('parent-funded replacements and unverified local spending invalidate independence',()=>{
  const [r,t]=setup()
  t.orders.push([6900,'pioneer',null,700])
  assert.throws(()=>assess(r,t))
  t.orders.pop()
  t.frames.at(-1).townSpend=0
  assert.throws(()=>assess(r,t))
})
test('must replace all three roles in the last 1500 ticks',()=>{
  const [r,t]=setup()
  t.orders[1][0]=6400
  assert.equal(assess(r,t).evidence,false)
})
