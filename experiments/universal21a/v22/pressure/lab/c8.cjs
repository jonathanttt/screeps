'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {hash}=require('./base.cjs')
function release(){
  const prev=require('./c7.cjs').release(),modules={...prev.modules}
  modules.capital=fs.readFileSync(require.resolve('./c8-policy.js'),'utf8').replaceAll('\r\n','\n')
  function edit(k,before,after){
    assert.equal(modules[k].split(before).length,2,before)
    modules[k]=modules[k].replace(before,()=>after)
  }
  edit('infra','const capacity = level >= 3 ? 8 : level === 2 ? 5 : 0',
    "const capacity = level >= 6 ? require('capital').capacity(room,state,extensions,vault,defense,crew) : level >= 3 ? 8 : level === 2 ? 5 : 0")
  edit('infra','const target = towerSite || ext ||',
    'const target = towerSite || (ext && (extensions.length < 8 || develop) && ext) ||')
  edit('u16scale','if (cap >= 700) return [...repeat(WORK, 5),',
    'if (cap >= 700) return [...repeat(WORK, Math.floor(cap/100)-2),')
  edit('u16scale','P.steps[4]) * 2.5)','P.steps[4]) * Math.max(2.5,workPerBody/2))')
  edit('u16scale','nextUpgrader(crew, fields, P, seatCount, cap, forecast)\n  if (upgrade',
    "nextUpgrader(crew, fields, P, seatCount, Math.min(cap,require('capital').price(room)), forecast)\n  if (upgrade")
  edit('u18adaptive','Memory.v13e.scaledSpawns = (Memory.v13e.scaledSpawns || 0) + 1',
    "{ Memory.v13e.scaledSpawns = (Memory.v13e.scaledSpawns || 0) + 1\n          if(scCost>700&&scaled.memory.role==='u'&&Memory.v13e.infra?.capital)Memory.v13e.infra.capital.large=Game.time }")
  const version='18c8-'+hash(JSON.stringify(modules)).slice(0,10)
  edit('main',prev.version,version)
  for(const [k,s] of Object.entries(modules)){
    new Function('module','require',s)
    for(const [,dep] of s.matchAll(/\brequire\(['"]([^'"]+)['"]\)/g))assert(Object.hasOwn(modules,dep),dep)
    if(s!==prev.modules[k])assert(['main','capital','infra','u16scale','u18adaptive'].includes(k))
  }
  return {modules,version}
}
module.exports={release}
