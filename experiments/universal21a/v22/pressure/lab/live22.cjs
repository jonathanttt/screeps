'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {hash}=require('./base.cjs')
const read=path=>fs.readFileSync(require.resolve(path),'utf8').replaceAll('\r\n','\n')
function release(){
  const base=require('./c7.cjs').release()
  const modules={...base.modules,live22:read('./live22.js'),v22Director:read('../../director.js')}
  function edit(k,a,b){
    assert.equal(modules[k].split(a).length,2,a)
    modules[k]=modules[k].replace(a,()=>b)
  }
  const mark='    const continuous ='
  edit('main',mark,`    try { require('live22').run(spawn,crew,status) }
    catch(e){status.industryError=String(e.stack||e).slice(0,300)}
`+mark)
  modules.main=modules.main.replaceAll('[V18 ','[V22 ')
  edit('infra','  const target = towerSite || ext || (storeSafe && vaultSite)',`  const mineralSite=storeSafe && !state.hold && !reserve && vault?.store[E]>=3200 &&
    Memory.live22?.allowBuild===Game.time-1 && sites.find(s=>s.structureType===STRUCTURE_EXTRACTOR)
  const target = towerSite || ext || (storeSafe && vaultSite) || mineralSite`)
  const version='22a-'+hash(JSON.stringify(modules)).slice(0,10)
  edit('main',base.version,version)
  for(const [k,s] of Object.entries(modules)){
    new Function('module','require',s)
    for(const [,key] of s.matchAll(/\brequire\(['"]([^'"]+)['"]\)/g))assert(Object.hasOwn(modules,key),key)
    if(s!==base.modules[k])assert(!/\.(attackController|claimController|dismantle|destroy|suicide|unclaim|send|deal|notify)\s*\(/.test(s))
  }
  return {modules,version}
}
module.exports={release}
