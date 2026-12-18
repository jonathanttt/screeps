'use strict'
// Static, mirrored stress fixture. No engine-side route blocks, injections or
// production changes. All ordinary Screeps traffic uses the real pathfinder.
const assert=require('node:assert/strict')
const {prepare:original}=require('../../v14/plan.cjs')
const {makePlan}=require('../../v9/grid.cjs')
const seeds=[906579],variants=['v14b','cap']
const threshold={minSamples:120,queueNumerator:70,queueDenominator:240}
const key=([x,y])=>y*50+x

function narrow(world,side){
  const room=side?8:0
  const point=x=>side?[49-x,40]:[x,9]
  const gates=[18,20].map(point),walls=[]
  const cells=world.terrain[room].split('')
  for(let x=11;x<=28;x++){
    const xy=point(x)
    if(x===18||x===20){
      assert.equal(cells[key(xy)],'0')
      continue
    }
    assert.notEqual(cells[key(xy)],'1')
    cells[key(xy)]='1'
    walls.push(xy)
  }
  world.terrain[room]=cells.join('')
  return {room,walls,gates}
}

function capCode(src){
  const old='  return Math.max(regular,Math.min(36,base+6+row.relief,Math.max(base+6,measured)))'
  assert.equal(src.split(old).length,2,'V14b backlog goal changed')
  const {minSamples,queueNumerator,queueDenominator}=threshold
  // The preceding V14b guard already excludes remote and non-relief lines.
  // Record a tick at most once per source even when spawn and routing both ask.
  return src.replace(old,()=>`  const expanded=${old.slice('  return '.length)}
  if(regular<=base && expanded>base && row.samples>=${minSamples} &&
      row.queue*${queueDenominator}>row.samples*${queueNumerator}){
    const goal=Math.min(base,regular)
    const m=row.cap15||(row.cap15={first:Game.time,ticks:0})
    if(m.last!==Game.time)m.ticks++
    m.last=Game.time
    m.base=base
    m.regular=regular
    m.expanded=expanded
    m.goal=goal
    m.queue=row.queue
    m.samples=row.samples
    return goal
  }
  return expanded`)
}

function prepare(seed,mode,variant){
  assert(seeds.includes(seed)&&mode==='open'&&variants.includes(variant))
  const game=original(seed,mode,'v14b')
  const {world,players,modules}=game
  game.stress={id:'twin-gates',rooms:[0,1].map(i=>narrow(world,i)),threshold:{...threshold}}
  assert.equal(world.terrain[8],world.terrain[0].split('').reverse().join(''))
  for(const [i,p] of players.entries()){
    const bot=modules[i]
    assert.equal(bot.plan,'module.exports='+JSON.stringify(p))
    const plan=makePlan(world,i,mode)
    // Replan against the *actual* narrowed world. Any change in route, score,
    // target, starting position, roster settings or route cost fails the test.
    assert.deepEqual(plan,{...p,terrain:[world.terrain[i?8:0],...p.terrain.slice(1)]})
    players[i]=plan
    bot.plan='module.exports='+JSON.stringify(plan)
    if(variant==='cap')bot.backlog=capCode(bot.backlog)
  }
  return game
}
module.exports={prepare,seeds,variants}
