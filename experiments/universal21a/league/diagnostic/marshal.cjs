'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
function patch(old,mode){
  assert(['Marshal','Hunt'].includes(mode))
  const m={...old,marshal:fs.readFileSync(require.resolve('./marshal-policy.js'),'utf8').replaceAll('\r\n','\n')}
  function edit(key,a,b){
    assert.equal(m[key].split(a).length,2,a)
    m[key]=m[key].replace(a,()=>b)
  }
  const a=" require('press').run(sp,own,s,before)",b=" require('block')(sp,homes,places,s,own)"
  edit('iCampaign',a+'\n'+b," require('marshal').begin()\n"+a+'\n'+b+"\n require('marshal').finish()")
  for(const key of ['block','press']){
    const spawn='if(sp.spawnCreep(body,name,{memory})!==OK)return'
    edit(key,spawn,"return require('marshal').offer(memory,body,()=>{\n  "+spawn+" false")
    edit(key,'Memory.v13e.lastSpawn=now','Memory.v13e.lastSpawn=now\n  return true\n })')
  }
  if(mode==='Hunt'){
    const observe="require('sentry').observe(book,Game.rooms,now)"
    edit('press',observe,observe+"\n  require('marshal').identify(book,now)")
    edit('press','const value=b.value+','const value=require(\'marshal\').rank(b,now)+b.value+')
  }
  for(const k of ['marshal','press','block','iCampaign'])new Function('module','require',m[k])
  return m
}
module.exports={patch}
