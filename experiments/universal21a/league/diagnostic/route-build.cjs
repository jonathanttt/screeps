'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {patch}=require('./convert-build.cjs')
const routes=['RouteBase','RouteAgain','Keep']
function build(old,arm){
  assert(routes.includes(arm))
  const m=patch(old,'Clear')
  if(arm!=='Keep')return m
  m.keep=fs.readFileSync(require.resolve('./route-policy.js'),'utf8').replaceAll('\r\n','\n')
  for(const k of ['u18adaptive','he_u18adaptive']){
    const mark='if (need > 0 && cargo && !firstUpgrade && tr !== protectedTruck) {'
    assert.equal(m[k].split(mark).length,2)
    m[k]=m[k].replace(mark,mark.replace('protectedTruck)',"protectedTruck && !require('keep')(tr,sp,base,ctrl,trucks,war))"))
    new Function('module','require',m[k])
  }
  return m
}
module.exports={routes,build}
