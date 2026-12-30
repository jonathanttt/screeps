'use strict'
// This analysis runs only on completed games. Replay creeps do not include
// body parts, actual targets, or remaining life. Do not turn these proxies
// into a rejection log for the controller.
const assert=require('node:assert/strict')
const path=require('node:path')
const {read}=require('../engine/score.cjs')
const {validate}=require('../four/publish.cjs')
const jobs=require('./wing-lock.json')
function examine(frame,i,home,rooms){
  const w=frame.switchI.league[i].wing
  const strong=!!(w?.primary&&w.delta[w.primary]>=2400)
  const force=frame.creeps.filter(c=>c[0]===i&&c[4]==='intercept')
  const armed=strong&&force.length>=3
  const other=new Set(frame.creeps.filter(c=>c[0]!==i&&c[4]==='intercept').map(c=>c[1]))
  const clients=frame.creeps.filter(c=>c[0]===i&&c[1]!==home&&['rm','rc'].includes(c[4])&&rooms[c[1]]!==w?.primary)
  const contact=armed&&clients.some(c=>other.has(c[1]))
  function adjacent(n){
    return Math.abs(Math.floor(home/4)-Math.floor(n/4))+Math.abs(home%4-n%4)===1
  }
  const near=contact&&clients.some(c=>adjacent(c[1])&&other.has(c[1]))
  const alone=near&&clients.some(c=>adjacent(c[1])&&other.has(c[1])&&!force.some(p=>p[1]===c[1]))
  return {strong,armed,contact,near,alone}
}
function review(j){
  const d=read(path.join(__dirname,'results',j.id+'.json.gz'))
  validate(j,d,true)
  const i=j.roles[j.versions.indexOf('Wing')],home=d.players[i].room
  assert.equal(d.players[i].version,'Wing')
  assert.deepEqual(d.rooms,Array.from({length:16},(_,k)=>'W'+(4-k%4)+'N'+(4-Math.floor(k/4))))
  const summary={seed:j.seed,rotation:j.rotation,seat:i,home:d.rooms[home],samples:0,strong:0,armed:0,contact:0,near:0,alone:0}
  for(const f of d.frames.slice(1)){
    const flags=examine(f,i,home,d.rooms)
    summary.samples++
    for(const k in flags)if(flags[k])summary[k]++
  }
  assert.equal(summary.samples,400)
  const {sent,arrived,returned,wait}=d.recovery[i].wingAudit
  assert(sent>=arrived&&arrived>=returned)
  return {...summary,sent,arrived,returned,wait}
}
if(require.main===module)require('./pool.cjs').saveOnce('wing-review.json',jobs.map(review))
module.exports={examine,review}
