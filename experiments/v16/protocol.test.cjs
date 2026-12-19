'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {results,compare}=require('./audit.cjs')
const {validate,format,exclude}=require('./draw.cjs')
const variants=['a','d']
const fake={...format,seeds:Array.from({length:10},(_,i)=>100000+i),variants,sourceHash:'test'}
test('freeze draw, variants and exclusions',()=>{
  assert.equal(validate(fake,variants,'test'),fake)
  const earlier=exclude.filter(n=>n>=100000).at(0)
  for(const delta of [{variants:['b','c']},{seeds:fake.seeds.slice(0,9)},{sourceHash:'changed'},
    {seeds:[earlier,...fake.seeds.slice(1)]},{seeds:[100001,...fake.seeds.slice(1)]}]){
    assert.throws(()=>validate({...fake,...delta},variants,'test'))
  }
})
const ok={rcl5:29999,missing:0},late={rcl5:30000,missing:0},timeout={rcl5:null,missing:1000}
test('distinguish strict, inclusive and censored results',()=>{
  const a=results([[ok,ok],[late,timeout]])
  assert.equal(a.before,2);assert.equal(a.both,1);assert.equal(a.inclusive,3);assert.equal(a.meanCapped,29999.5)
  assert.equal(a.missing,1000);assert.equal(a.upgrade,null)
  assert.equal(compare(timeout,late),'second');assert.equal(compare(ok,ok),'tie')
  assert.equal(compare(timeout,timeout),'neither')
})
test('90 percent of starts need not mean 9 successful maps',()=>{
  const result=results([...Array(8).fill([ok,ok]),[ok,timeout],[timeout,ok]])
  assert.equal(result.seatTarget,true);assert.equal(result.pairedTarget,false)
})
