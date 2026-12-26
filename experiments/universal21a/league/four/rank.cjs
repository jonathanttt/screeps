'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {read,income}=require('../engine/score.cjs')
const {measures}=require('../../v22/publish.cjs')
const {schedule}=require('./run.cjs')
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length
function game(j){
  const d=read(path.join(__dirname,'results',j.id+'.json.gz'))
  require('./publish.cjs').validate(j,d,true)
  assert.equal(d.pairs.length,6)
  assert.equal(d.frames.length,1+d.limit/50)
  const f=d.frames.at(-1),old=d.frames.at(-101)
  const engaged=d.pairs.filter(p=>p.nearTicks>0).length
  const sides=j.roles.map((seat,i)=>{
    const r=measures(d.frames,d.frames.length-1,seat)
    return {version:j.versions[i],seat,score:r.score,tail:(income(f,seat)-income(old,seat))/5000,delivered:r.delivered,
      military:r.military,losses:r.losses,upgrades:r.upgrades,liquid:r.liquid,storage:r.storage}
  })
  return {rotation:j.rotation,engaged,sides}
}
function summarize(rows){
  return rows[0].map(({version},i)=>{
    const a=rows.map(x=>x[i])
    assert(a.every(r=>r.version===version))
    const result={version}
    for(const key of ['score','tail','delivered','military','losses','upgrades','liquid','storage']) {
      assert(a.every(r=>Number.isFinite(r[key])))
      result[key]=mean(a.map(r=>r[key]))
    }
    const differences=rows.map(x=>x[i].score-Math.max(...x.filter((_,k)=>k!==i).map(r=>r.score)))
    result.wins=differences.filter(v=>v>0).length
    result.worst=Math.min(...differences)
    return result
  })
}
function rank(group){
  assert(['pilot','challenge','defend'].includes(group))
  const jobs=schedule(group),maps=[]
  for(const seed of require('./draw.json')[group]){
    const games=jobs.filter(j=>j.seed===seed).map(game)
    assert.equal(games.length,4)
    maps.push({seed,games,rows:summarize(games.map(g=>g.sides))})
  }
  const table=summarize(maps.map(m=>m.rows)).sort((a,b)=>b.score-a.score||b.wins-a.wins||b.worst-a.worst||a.version.localeCompare(b.version))
  const top=table[0],second=table[1]
  return {group,maps,table,clear:top.score>second.score&&top.wins>maps.length/2,
    all:top.wins===maps.length,lead:top.score/second.score-1}
}
function save(group){
  const d=rank(group)
  fs.writeFileSync(path.join(__dirname,group+'.json'),JSON.stringify(d,null,2)+'\n')
  console.table(d.table)
}
if(require.main===module)save(process.argv[2])
module.exports={rank,save,summarize}
