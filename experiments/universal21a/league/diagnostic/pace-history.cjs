'use strict'
// Exploratory historical comparison, not independent policy trials.
// Drop the Harbor repeat of Succession's two seeds. Do not train on Pace.
const assert=require('node:assert/strict'),path=require('node:path')
const {read}=require('../engine/score.cjs'),{validate}=require('../four/publish.cjs')
const {fronts}=require('./pace-fronts.cjs')
const studies=['masters','dividend','lifeline','landing','succession']
function score(row){
  const sorted=row.rooms.slice().sort((a,b)=>b.start.own-a.start.own||a.index-b.index)
  const [main,...other]=sorted
  if(!main||main.start.own<10000||main.late.own*2>main.start.own)return
  const loss=main.start.own-main.late.own
  const change=row.harvest[1]-row.harvest[0]
  const gain=change+loss
  assert.equal(gain,other.reduce((s,r)=>s+r.late.own-r.start.own,0))
  const contender=other[0],best=other.slice().sort((a,b)=>b.late.own-a.late.own||a.index-b.index)[0]
  const contact=main.start.miners>0&&main.start.both*2>=main.start.miners
  const backup=(contender?.start.own||0)>=main.start.own/2
  return {seed:row.seed,rotation:row.rotation,watch:row.watch,home:row.home,version:row.version,
    room:main.room,index:main.index,before:main.start.own,after:main.late.own,loss,gain,
    change,delivery:row.income[1]-row.income[0],contact,backup,
    runnerUp:contender?.start.own?contender.room:null,strongest:best?.late.own?best.room:null}
}
const median=a=>{const v=a.slice().sort((x,y)=>x-y);return v.length?(v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2:null}
function group(rows){
  const eligible=rows.filter(a=>a.runnerUp&&a.strongest)
  return {n:rows.length,offset:rows.filter(a=>a.change>=0).length,
    paid:rows.filter(a=>a.delivery>=0).length,match:eligible.filter(a=>a.runnerUp===a.strongest).length,
    known:eligible.length,median:median(rows.map(a=>a.delivery))}
}
function report(){
  const cases=[],maps=new Set()
  let runs=0,eligible=0
  for(const study of studies){
    const jobs=require('./'+study+'-lock.json')
    for(const seed of new Set(jobs.map(j=>j.seed))){
      assert(!maps.has(seed))
      maps.add(seed)
    }
    for(const job of jobs){
      const d=read(path.join(__dirname,'results',job.id+'.json.gz'))
      validate(job,d,true)
      runs++
      for(const i of d.roles){
        const row=fronts(d,i)
        if(row.rooms.some(a=>a.start.own>=10000))eligible++
        const event=score(row)
        if(event)cases.push({...event,study})
      }
    }
  }
  return {studies,maps:maps.size,runs,seats:runs*4,eligible,cases,all:group(cases),
    balanced:group(cases.filter(a=>a.backup)),thin:group(cases.filter(a=>!a.backup)),
    byMap:[...maps].map(seed=>({seed,...group(cases.filter(e=>e.seed===seed))}))}
}
if(require.main===module){
  const data=report()
  require('./pool.cjs').saveOnce('pace-history.json',data)
  const {cases,...summary}=data
  console.log(JSON.stringify(summary))
}
module.exports={score,group,report}
