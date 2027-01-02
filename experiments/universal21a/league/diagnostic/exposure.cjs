'use strict'
// Retrospective only. None of the other players' production appears in a game module.
const assert=require('node:assert/strict')
function inspect(job,d,match){
  const s=job.seat,o=d.players.findIndex(p=>p.version===match.rival)
  assert.notEqual(o,-1)
  assert.equal(job.index,match.index)
  assert.equal(job.variant,match.v)
  assert.equal(s,job.roles[3])
  assert.deepEqual(d.players.map(p=>p.hash),job.hashes)
  assert.equal(d.rooms[d.players[s].room],match.home)
  assert.equal(d.rooms[d.players[o].room],match.other)
  assert.equal(d.recorded,20000)
  assert.equal(d.frames.length,401)
  const end=d.frames.at(-1)
  const fields=Object.entries(end.scores[o].rooms).map(([room,output])=>{
    const k=d.rooms.indexOf(room)
    assert(k>=0&&k!==d.players[o].room)
    const distance=p=>Math.abs(p%4-k%4)+Math.abs(Math.floor(p/4)-Math.floor(k/4))
    const near=distance(d.players[s].room),theirs=distance(d.players[o].room)
    const orders=d.pursuit.orders.filter(q=>q.press&&q.target===room)
    let past=0,seen=0,active=0,contact=0,armed=0,first=null,entry=null
    for(const [i,f] of d.frames.entries()){
      assert.equal(f.tick,i*50||1)
      const total=f.scores[o].rooms[room]||0
      const own=f.creeps.filter(([id,j])=>id===s&&j===k)
      const gain=total-past
      assert(gain>=0)
      if(own.length){
        seen++
        entry??=f.tick
      }
      if(gain){
        first??=f.tick
        active+=gain
        if(own.length)contact+=gain
        if(own.some(c=>c[4]==='intercept'))armed+=gain
      }
      past=total
    }
    assert.equal(active,output)
    const sight=d.pursuit.press.book?.[room]?.first??null
    if(orders.length)assert(sight&&sight<=orders[0].tick)
    return {room,output,near,theirs,seen,contact,armed,first,entry,sight,press:orders.length,order:orders[0]?.tick??null}
  }).sort((a,b)=>b.output-a.output)
  const sum=k=>fields.reduce((n,a)=>n+a[k],0),total=sum('output')
  assert.equal(total,end.scores[o].remoteHarvest)
  assert.equal(end.scores[o].upgrades-end.scores[s].upgrades,-match.checkpoints[3].up)
  assert.equal(end.scores[s].remoteHarvest,match.checkpoints[3].mined)
  assert.equal(end.flow[o].delivered,match.checkpoints[3].received)
  return {index:job.index,v:job.variant,rival:match.rival,total,contact:sum('contact'),armed:sum('armed'),
    distant:fields.filter(f=>f.near>=3).reduce((n,f)=>n+f.output,0),
    press:d.pursuit.orders.filter(q=>q.press).length,productive:sum('press'),fields}
}
function report(){
  const {file}=require('./pursuit.cjs'),{read}=require('../engine/score.cjs')
  const matches=require('./league-gap.cjs').breakdown(require('./rotation-results.json'))
  return matches.map(g=>{
    const job=require('./pursuit-'+g.v+'-lock.json').find(j=>j.index===g.index)
    return inspect(job,read(file(job.id)),g)
  })
}
module.exports={report,inspect}
if(require.main===module){
 const games=report()
 require('node:fs').writeFileSync(require('node:path').join(__dirname,'exposure-results.json'),JSON.stringify(games,null,2)+'\n')
 for(const g of games){
  const f=g.fields[0]
  console.log(g.index,g.v,g.rival,g.total,g.distant,g.contact,g.armed,g.productive+'/'+g.press,f.room,f.output,f.near,f.seen,f.press)
 }
}
