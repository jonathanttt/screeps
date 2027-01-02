'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {update,pick}=require('./beacon-policy.js')
const {contacts}=require('./priority-audit.cjs')
const levels=require('@screeps/common/lib/constants').CONTROLLER_LEVELS
function load(){
  const memory={},game={time:50,rooms:{}},live={exports:{}}
  const execute=new Function('module','Game','Memory','require','CONTROLLER_LEVELS','RoomPosition','ERR_NO_PATH',
    require('node:fs').readFileSync(require.resolve('./beacon-live.js'),'utf8'))
  execute(live,game,memory,k=>{assert.equal(k,'beacon');return {update,pick}},levels,
    class Position{constructor(x,y,name){this.roomName=name}},-2)
  return {memory,game,...live.exports}
}
test('public cumulative progress with expiry, insufficient evidence and ties',()=>{
  const book={}
  update(book,'a',3,1000,2500,levels)
  assert.equal(book.a.total,46200)
  assert.equal(pick(book,3000),null)
  update(book,'b',3,1800,2500,levels)
  assert.equal(pick(book,3000),null)
  update(book,'b',3,20000,2500,levels)
  assert.equal(pick(book,3000),'b')
  assert.equal(pick(book,4701),null)
})
test('use only own sight before spawn, respect updates clearing cargo',()=>{
  const homes=[0,5,10,15],f=(tick,creeps)=>({tick,creeps,holders:[],scores:[]})
  const d=[f(1,[[1,8,0,0,'c',200]]),f(50,[[0,8],[1,8,0,0,'rc',210]]),f(100,[[0,8]])]
  assert.equal(contacts(d,homes,0,50).size,0)
  assert(contacts(d,homes,0,100).get(8).has(1))
  assert.equal(contacts(d,homes,0,101).get(8).size,0)
})
test('use the original eligibility rules and keep the old target if rerouting is not legal',()=>{
  const {choose,carrier}=load()
  const enemy=username=>({owner:{username},store:{energy:91}})
  assert.equal(carrier([enemy('a'),enemy('b')]),null)
  const book={A:{},B:{carrier:carrier([enemy('b')]),blocked:true}}
  const rank=b=>Object.keys(b).find(k=>!b[k].blocked)
  assert.equal(choose(book,{first:'p:b'},rank).target,'A')
  book.B.blocked=false
  assert.equal(choose(book,{first:'p:b'},rank).target,'B')
  assert.equal(choose(book,{first:null},rank).target,'A')
  assert.equal(choose(book,{first:'p:b'},()=>null).target,null)
})
test('patrol borrows only a second active scout and ends on sight without using hostile rooms for transit',()=>{
  const {game,observe,patrol}=load()
  game.rooms.X={name:'X',controller:{owner:{username:'rich'},level:3,progress:800,safeMode:7000}}
  const a=observe()
  game.rooms={}
  game.time+=901
  const c={name:'one',ticksToLive:700,moveTo:p=>{assert.equal(p.roomName,'X');return 0}}
  assert.equal(patrol(c,[c],game.time,'Y'),false)
  assert.equal(patrol(c,[c,{name:'two'}],game.time,'Y'),true)
  game.rooms.X={controller:{owner:{username:'rich'}}}
  assert.equal(patrol(c,[c,{name:'two'}],game.time+1,'Y'),false)
  assert.equal(a.sent,1)
  assert.equal(a.visits,1)
})
test('frozen branches share the same sensing code and differ only by the patrol switch',()=>{
  const {build}=require('./pursuit.cjs')
  for(const index of [1,4]){
    const a=build(index,'Beacon'),b=build(index,'Circuit')
    for(const {job:j} of [a,b])assert.deepEqual(j,require('./pursuit-'+j.variant+'-lock.json').find(x=>x.index===index))
    const x=a.r.modules[a.job.seat],y=b.r.modules[b.job.seat]
    assert.deepEqual(Object.keys(x).filter(k=>x[k]!==y[k]),['block'])
  }
})
