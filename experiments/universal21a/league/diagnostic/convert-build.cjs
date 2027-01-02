'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
function patch(old,arm){
  if(arm==='OneOrder')return require('./sortie-build.cjs').apply(patch(old,'Recon'),arm)
  if(arm==='Observe'||arm==='Recon'){
    const m=patch(old,'Clear')
    m.reconIntel=fs.readFileSync(require.resolve('./recon-policy.js'),'utf8').replaceAll('\r\n','\n')
    for(const [a,b] of [
      ['if(book[r]?.closed&&c.room.name!==r){','if(book[r]?.closed&&c.room.name!==r&&!(peek?.unit===c.name&&peek.dest===name&&r===name)){'],
      [' for(const c of scouts){',` const peek=require('reconIntel').plan(scouts,book,now,${arm==='Recon'})
 for(const c of scouts){
   if(peek?.unit===c.name){travel(c,peek.dest);continue}`]
    ]){
      assert.equal(m.block.split(a).length,2)
      m.block=m.block.replace(a,b)
    }
    new Function('module','require',m.block)
    return m
  }
  if(arm==='Again')return patch(old,'Clear')
  if(arm==='Stand'||arm==='Contest'){
    const m=patch(old,'Clear')
    return require('./sortie-build.cjs').apply(m,arm)
  }
  if(arm==='Clear'||arm==='ClearLong'){
    const m={...old}
    // An empty retired miner can still walk. Continue past the entrance
    // before parking. Preserve the original retreat and last delivery.
    const mark='else if(c.pos.isNearTo(sp)||isEdge(c.pos))walk(c,sp.room.controller.pos,3)\n })'
    const move='else if(c.pos.isNearTo(sp)||Math.min(c.pos.x,c.pos.y,49-c.pos.x,49-c.pos.y)<4)walk(c,sp.room.controller.pos,3)\n })'
    for(const k of ['u18remote','he_u18remote']){
      assert.equal(m[k].split(mark).length,2)
      m[k]=m[k].replace(mark,move)
      new Function('module','require',m[k])
    }
    return m
  }
  if(arm==='Space'){
    const m=patch(old,'Bend')
    let src=m.landing
    function insert(a,b){assert.equal(src.split(a).length,2);src=src.replace(a,b)}
    insert('  const choices=[]',`  const choices=[]
  const log=Memory.gateProbe.cells||={}
  const note=k=>{log[k]=(log[k]||0)+1}`)
    insert('if(t&TERRAIN_MASK_WALL||room.lookForAt(LOOK_CREEPS,i,j).length)continue',`if(t&TERRAIN_MASK_WALL){note('wall');continue}
    const peer=room.lookForAt(LOOK_CREEPS,i,j)[0]
    if(peer){note('occupied-'+(peer.my?peer.memory.role:'other')+'-'+i+'-'+j);continue}`)
    insert('if(structures.some(obstacle))continue',"if(structures.some(obstacle)){note('building');continue}")
    insert("if(!depth&&!require('bend')(land,i,j))continue","if(!depth&&!require('bend')(land,i,j)){note('pocket');continue}")
    insert('if(!dest||c.move(c.pos.getDirectionTo(dest.i,dest.j))!==OK)return false',`if(!dest){note('none');return false}
  const move=c.move(c.pos.getDirectionTo(dest.i,dest.j))
  note('move'+move)
  if(move!==OK)return false`)
    new Function('module','require',src)
    m.landing=src
    return m
  }
  if(arm==='Bend'){
    const m=patch(old,'Gate')
    m.bend=fs.readFileSync(require.resolve('./bend-policy.js'),'utf8').replaceAll('\r\n','\n')
    const mark='if(!depth)continue'
    assert.equal(m.landing.split(mark).length,2)
    m.landing=m.landing.replace(mark,"if(!depth&&!require('bend')(land,i,j))continue")
    new Function('module','require',m.landing)
    return m
  }
  if(arm==='Gate'){
    const m=patch(old,'Return')
    m.gate=fs.readFileSync(require.resolve('./gate-policy.js'),'utf8').replaceAll('\r\n','\n')
    const key="!recall&&!unsafeExit&&!intercepted&&require('return').land(c,sp,obstacle)"
    for(const k of ['u18remote','he_u18remote']){
      assert.equal(m[k].split(key).length,2)
      m[k]=m[k].replace(key,"require('gate')(c,sp,obstacle,recall,unsafeExit,intercepted)")
      new Function('module','require',m[k])
    }
    return m
  }
  if(arm==='Sweep'){
    const m={...old,sweep:fs.readFileSync(require.resolve('./sweep-policy.js'),'utf8').replaceAll('\r\n','\n')}
    for(const key of ['u18adaptive','he_u18adaptive']){
      const a='const drop = active.room',b='.sort((a,b)=>b.amount-a.amount)[0]'
      assert.equal(m[key].split(a).length,2)
      assert.equal(m[key].split(b).length,2)
      m[key]=m[key].replace(a,"const drop = require('sweep').choose(active.room").replace(b,', free)')
      new Function('module','require',m[key])
    }
    return m
  }
  if(arm==='Flow')return patch(patch(old,'Dock'),'Spend')
  assert(['Base','Repeat','Drain','Spend','Dock','Return'].includes(arm))
  if(arm==='Base'||arm==='Repeat')return old
  const m={...old,conversion:fs.readFileSync(require.resolve('./convert-policy.js'),'utf8').replaceAll('\r\n','\n')}
  if(arm==='Return'){
    delete m.conversion
    for(const key of ['landing','return'])m[key]=fs.readFileSync(require.resolve('./'+key+'-policy.js'),'utf8').replaceAll('\r\n','\n')
    for(const key of ['u18remote','he_u18remote']){
      const mark="const yieldExit=m.role==='rc'&&"
      edit(key,mark,"if(m.role==='rc'&&!recall&&!unsafeExit&&!intercepted&&require('return').land(c,sp,obstacle))continue\n  "+mark)
    }
    return m
  }
  if(arm==='Dock'){
    delete m.conversion
    m.dockFlow=fs.readFileSync(require.resolve('./dock-flow.js'),'utf8').replaceAll('\r\n','\n')
  }
  function edit(k,a,b){
    assert.equal(m[k].split(a).length,2,k)
    m[k]=m[k].replace(a,()=>b)
    new Function('module','require',m[k])
  }
  for(const prefix of ['','he_']){
    if(arm==='Dock'){
      const k=prefix+'u18adaptive'
      edit(k,'const assigned = bays.map(',"const dockPlan=require('dockFlow').map(workers,bays,seats,stores,controller)\n    const assigned = bays.map(")
      edit(k,'const dock = bays[m.dock]',"m.dock=dockPlan(tr,m.dock,tr===protectedTruck,cargo)\n      const dock = bays[m.dock]")
      continue
    }
    if(arm==='Spend'){
      const anchor='const target=techBid.target'
      edit(prefix+'u16scale',anchor,"require('conversion').demand(Memory.v13eStatus,Memory.v21i.j,techBid,work,room)\n  "+anchor)
      continue
    }
    const k=prefix+'u18adaptive',mark='fleet.observe(sp, P, flows, piles, trucks)'
    edit(k,mark,mark+"\n    require('conversion').scan(flows,piles,trucks)")
    const set='d.goal = economy.carry(sp, d.f, base, fleet.target(sp, P, d.f, base))'
    edit(k,set,set+"\n      d.goal = require('conversion').capacity(d.f,d.goal)")
    const target="require('kPlus').invest(f,room)"
    edit(prefix+'u16scale',target,"require('conversion').capacity(f,"+target+")")
  }
  return m
}
module.exports={patch}
