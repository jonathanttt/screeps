'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
function patch(old){
  const m={...old,netCarry:fs.readFileSync(path.join(__dirname,'net-carry.js'),'utf8').replaceAll('\r\n','\n')}
  function edit(key,line,next){
    assert.equal(m[key].split(line).length,2,key+' '+line)
    m[key]=m[key].replace(line,()=>next)
  }
  for(const prefix of ['','he_']){
    const tick=prefix+'u18adaptive',scale=prefix+'u16scale'
    const see='fleet.observe(sp, P, flows, piles, trucks)'
    edit(tick,see,see+"\n    require('netCarry').observe(sp,flows,piles,war?.restart)")
    const use=(key,line,q)=>edit(key,line,"require('netCarry').adjust("+(q?'f,':'d.f,')+line+','+q+')')
    use(tick,'economy.carry(sp, d.f, base, fleet.target(sp, P, d.f, base))',false)
    use(scale,'economy.carry(sp, f, base, Number.isFinite(desired) && desired > 0 ? desired : base)',true)
    use(scale,"require('kPlus').invest(f,room)",true)
    for(const key of [tick,scale])new Function('module','require',m[key])
  }
  return m
}
function lock(){
  const list=require('./pursuit-Tap-lock.json').map(a=>{
    const j=require('./pursuit.cjs').build(a.index,'NetCarry').job
    for(const k of ['index','seed','terrain','home','rotation','seat','ticks','roles','site'])assert.deepEqual(j[k],a[k])
    for(const i of j.roles.slice(0,3))assert.equal(j.hashes[i],a.hashes[i])
    assert.notEqual(j.hashes[j.seat],a.hashes[a.seat])
    return j
  })
  assert.equal(new Set(list.map(j=>j.normalized[3])).size,1)
  require('./pool.cjs').saveOnce('pursuit-NetCarry-lock.json',list)
  return list
}
function tasks(){
  return lock().map(j=>({key:j.id,script:'pursuit.cjs',args:['run',j.index,j.variant],done:require('./pursuit.cjs').file(j.id)}))
}
module.exports={patch,lock,tasks}
if(require.main===module){
  if(process.argv[2]==='race')require('./fork-queue.cjs').queue(tasks(),2).catch(e=>{console.error(e);process.exitCode=1})
  else console.table(lock().map(j=>[j.variant,j.index,j.hashes[j.seat].slice(0,10)]))
}
