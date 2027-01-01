'use strict'
// Retrospective proxy, not part of a player's decision. Only the 50-tick
// snapshots strictly before an attack are used to label its exposure.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {read}=require('../engine/score.cjs')
const {harvestByRoom}=require('./quarters.cjs')
function classify(d,i,event){
  const {tick,target,room,delay}=event
  if(target!==room||tick>d.limit-600)return null
  const k=Math.floor((tick-1)/50)
  if(k<13)return null
  const start=d.frames[k-12],end=d.frames[k]
  assert(end.tick<tick&&tick-end.tick<=50&&end.tick-start.tick===600)
  const total=end.scores[i].remoteHarvest-start.scores[i].remoteHarvest
  const sites=harvestByRoom(start.scores,end.scores,i,total)
  const site=sites.find(r=>r.room===target)
  if(!site||site.own===sites[0].own)return null
  const delivered=end.flow[i].delivered-start.flow[i].delivered
  const index=d.rooms.indexOf(target)
  assert(index>=0&&delivered>=0)
  const present=end.creeps.some(c=>c[0]===i&&c[1]===index&&c[4]==='intercept')
  return {tick,target,index,delivered,prior:site.own,present,delay,
    high:delivered>4800,dry:delay==null||delay>600}
}
function count(rows){
  return [true,false].map(high=>{
    const group=rows.filter(r=>r.high===high)
    const dry=group.filter(r=>r.dry)
    return {high,events:group.length,dry:dry.length,absent:dry.filter(r=>!r.present).length,
      seats:new Set(dry.map(r=>r.seed+'/'+r.rotation+'/'+r.seat)).size}
  })
}
function build(name){
  assert(['crown','atlas','picket','wing','masters','dividend','lifeline','landing','succession','harbor','pace','anchor'].includes(name))
  const jobs=require('./'+name+'-lock.json')
  const rows=[]
  for(const j of jobs){
    const d=read(path.join(__dirname,'results',j.id+'.json.gz'))
    require('../four/publish.cjs').validate(j,d,true)
    for(const [watch,seat]of j.roles.entries()){
      for(const e of d.recovery[seat].episodes){
        const o=classify(d,seat,e)
        if(o)rows.push({seed:j.seed,rotation:j.rotation,watch,seat,version:j.versions[watch],...o})
      }
    }
  }
  const summary=count(rows)
  const byVersion=jobs[0].versions.map(version=>({version,groups:count(rows.filter(r=>r.version===version))}))
  return {summary,byVersion,rows}
}
if(require.main===module){
  const name=process.argv[2]||'crown'
  const report=build(name)
  console.log(JSON.stringify([report.summary,report.byVersion]))
  fs.writeFileSync(path.join(__dirname,name+'-interruptions.json'),JSON.stringify(report,null,2)+'\n')
}
module.exports={classify,count,build}
