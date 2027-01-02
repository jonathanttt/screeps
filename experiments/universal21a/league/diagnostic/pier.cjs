'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
function patch(base){
 assert(!base.pier)
 const m={...base,pier:fs.readFileSync(require.resolve('./pier-policy.js'),'utf8').replaceAll('\r\n','\n')}
 for(const pre of ['','he_']){
  function edit(key,from,to){
    const k=pre+key
    assert.equal(m[k].split(from).length,2,k)
    m[k]=m[k].replace(from,()=>to)
    new Function('module','require',m[k])
  }
  const marker='function service(c, target, sp, state) {'
  edit('infra',marker,marker+"\n  if(require('pier').build(c,target,sp,walk))return")
  const remote='function unload(c,sp,locals){'
  edit('u18remote',remote,remote+"\n  if(require('pier').serve(c,sp,locals))return")
  const local='      const available = bays'
  edit('u18adaptive',local,"      if(tr!==protectedTruck&&require('pier').serve(tr,sp,local))continue\n"+local)
 }
 return m
}
module.exports={patch}
