'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const source=require('node:fs').readFileSync(require.resolve('./volley-policy.js'),'utf8')
const mod={}
new Function('module','RANGED_ATTACK','ATTACK','MOVE','TERRAIN_MASK_WALL','TERRAIN_MASK_SWAMP','OK',source)(mod,'r','a','m',1,2,0)
const {shot,step}=mod.exports
function unit(x,y,r=1,hits=100){
  return {id:x+'-'+y,pos:{x,y,getDirectionTo:(x,y)=>[x,y]},hits,room:{name:'R',getTerrain:()=>({get:()=>0})},
    getActiveBodyparts:t=>t==='m'?1:t==='r'?r:0,move(p){this.dest=p;return 0},
    rangedAttack(target){this.hit=target;return 0},rangedMassAttack(){this.mass=true;return 0}}
}
test('two shooters finish a wounded target without spending a second shot on it',()=>{
  const a=unit(10,10),b=unit(11,10),foe=unit(13,10,1,10),other=unit(13,11)
  const book={},s={mass:0,switches:0,fired:0}
  for(const c of [a,b])shot(c,foe,[foe,other],[a,b],()=>0,s,book)
  assert.equal(a.hit,foe)
  assert.equal(b.hit,other)
  assert.equal(s.fired,2)
  assert.equal(s.switches,1)
})
test('an adjacent cluster is hit with one area attack',()=>{
  const a=unit(10,10),foe=unit(10,11),other=unit(11,10)
  const book={},s={mass:0,switches:0,fired:0}
  shot(a,foe,[foe,other],[a],()=>0,s,book)
  assert.equal(a.mass,true)
  assert.equal(book[foe.id],10)
  assert.equal(book[other.id],10)
})
test('outnumbered shooter can step out of both ranges without entering a wall',()=>{
  const a=unit(10,10),foe=unit(13,10),other=unit(13,11),s={steps:0,held:0,evaded:0}
  const live={clients:[],enemies:[foe,other]}
  a.room.getTerrain=()=>({get:(x,y)=>x===9&&y!==11?1:0})
  assert(step(a,live,[a],foe,s,new Set()))
  assert.deepEqual(a.dest,[9,11])
  assert.equal(s.evaded,1)
  const b=unit(10,10)
  assert(step(b,{clients:[],enemies:[foe]},[b],foe,s,new Set()))
  assert.equal(b.dest,undefined)
  assert.equal(s.held,1)
})
test('economic orders and civilian role logic stay identical to Anchor',()=>{
  const old=require('./anchor.cjs').roster().Anchor.m
  const m=require('./volley.cjs').patch(old)
  assert.deepEqual(Object.keys(m).filter(k=>old[k]!==m[k]).sort(),['block','volley'])
})
