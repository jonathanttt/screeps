'use strict'
const assert=require('node:assert/strict'),path=require('node:path')
const {read}=require('../engine/score.cjs'),{validate}=require('../four/publish.cjs')
const actions={pause:'pause',restore:'restore',rescues:'rescue',paid:'claim',divert:'divert',relieved:'injured'}
function window(d,i,stop,k){
  const frames=d.frames,old=stop-10
  if(old<0||stop>=frames.length)return null
  const change=get=>get(frames[stop])-get(frames[old])
  const income=change(f=>f.flow[i].delivered)
  if(k<0)return {income}
  const name=d.rooms[k],mine=p=>change(f=>f.scores[p].rooms[name]||0)
  const theirs=d.players.reduce((n,_,p)=>p===i?n:n+mine(p),0)
  const held=frames.slice(old+1,stop+1).filter(f=>f.holders[k]===i).length
  return {income,own:mine(i),theirs,held}
}
function review(d,i){
  const row=t=>d.frames[t].switchI.league[i].anchor
  const events=[]
  for(let t=1;t<d.frames.length;t++){
    const a=row(t),b=row(t-1)
    for(const [field,action] of Object.entries(actions)){
      const n=a[field]-b[field]
      assert(Number.isInteger(n)&&n>=0)
      if(!n)continue
      // Several events can share one frame. Attribute a room only when the
      // last recorded action actually identifies the event in that interval.
      const last=a.last,at=last?.at
      const known=last?.action===action&&at>=d.frames[t-1].tick&&at<=d.frames[t].tick
      const room=known?last.room:null
      const k=known?d.rooms.indexOf(room):-1
      if(known)assert(k>=0)
      events.push({t:d.frames[t].tick,at:known?at:null,action,n,room,k,
        before:window(d,i,t-1,k),after:window(d,i,t+12,k)})
    }
  }
  for(const [key,action] of Object.entries(actions)){
    assert.equal(events.filter(e=>e.action===action).reduce((n,r)=>n+r.n,0),row(400)[key])
  }
  return events
}
function build(){
  const jobs=require('./anchor-lock.json'),{rows}=require('./anchor-results.json')
  const fronts=new Map()
  const result=jobs.map(job=>{
    const d=read(path.join(__dirname,'results',job.id+'.json.gz'))
    validate(job,d,true)
    const i=job.roles[3],seed=job.seed
    const trial=rows.find(x=>x.seed===seed&&x.seat===i&&x.version==='Anchor')
    const parent=rows.find(x=>x.seed===seed&&x.seat===i&&x.version==='Harbor')
    const change=k=>trial[k]-parent[k]
    assert.equal(trial.rotation,job.rotation)
    for(const player of job.roles){
      const row=require('./pace-fronts.cjs').fronts(d,player)
      fronts.set([seed,player,row.version].join('/'),row)
    }
    const events=review(d,i)
    const seats=job.roles.map(s=>d.frames.at(-1).switchI.league[s].anchor)
    assert.deepEqual(seats[3],trial.anchor)
    return {seed,seat:i,room:d.rooms[d.players[i].room],rotation:job.rotation,reference:parent.rotation,
      a:trial.anchor,b:parent.anchor,growth:change('growth'),tail:change('tail'),delivered:change('delivered'),
      war:change('military'),upgrades:change('upgrades'),loss:-change('survival'),events}
  })
  for(const row of result){
    const views=jobs[0].versions.map(v=>fronts.get([row.seed,row.seat,v].join('/')))
    assert(views.every(x=>x.home===row.room))
    row.sites=[...new Set(views.flatMap(x=>x.rooms.map(r=>r.index)))].map(index=>{
      const cells=views.map(a=>{
        const x=a.rooms.find(r=>r.index===index)
        return {rotation:a.rotation,watch:a.watch,early:x?.start.own||0,late:x?.late.own||0,
          reserve:x?.late.reserve??null,rival:x?.late.rival??null,armed:x?.late.armed??null}
      })
      return {index,room:views.flatMap(x=>x.rooms).find(r=>r.index===index).room,cells}
    }).sort((a,b)=>Math.max(...b.cells.map(x=>x.late))-Math.max(...a.cells.map(x=>x.late)))
    for(const [i,a]of views.entries())for(const [k,key]of ['early','late'].entries())
      assert.equal(row.sites.reduce((s,r)=>s+r.cells[i][key],0),a.harvest[k])
  }
  return result
}
if(require.main===module)require('./pool.cjs').saveOnce('anchor-review.json',build())
module.exports={window,review,build}
