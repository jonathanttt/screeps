'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const arms=['Original','Repeat','Post','Medic']
function patch(old,arm){
  assert(arms.includes(arm))
  if(arm==='Original'||arm==='Repeat')return old
  const m={...old,sentry:fs.readFileSync(require.resolve('./sentry-policy.js'),'utf8').replaceAll('\r\n','\n')}
  function edit(a,b){
    assert.equal(m.press.split(a).length,2,a)
    m.press=m.press.replace(a,()=>b)
  }
  edit('  scout(book,now)',"  scout(book,now)\n  require('sentry').observe(book,Game.rooms,now)")
  edit('  if(!b||b.protected||now-b.seen>185||now-m.sent>570||!c.getActiveBodyparts(RANGED_ATTACK)){',`  const post=require('sentry')
  if(c.getActiveBodyparts(HEAL)&&(c.hits<c.hitsMax||c.room.name===target))c.heal(c)
  if(!post.stay(c,b,now)&&(!b||b.protected||now-b.seen>185||now-m.sent>570||!c.getActiveBodyparts(RANGED_ATTACK))){`)
  edit('  const near=valued.filter',`  if(post.cover(c,b,now)){a.held=(a.held||0)+1;b.firstGuard??=now;return}
  const near=valued.filter`)
  edit('  if(sp.spawnCreep([MOVE,RANGED_ATTACK],name,{memory})!==OK)return',`  const body=require('sentry').purchase(book[target],sp.room,now,${arm==='Medic'})
  if(sp.spawnCreep(body,name,{memory})!==OK)return
  const paid=body.reduce((n,k)=>n+BODYPART_COST[k],0)`)
  edit('a.spent+=200','a.spent+=paid')
  edit("tag:'raid',cost:200,target","tag:'raid',cost:paid,target")
  for(const key of ['press','sentry'])new Function('module','require',m[key])
  return m
}
module.exports={arms,patch}
