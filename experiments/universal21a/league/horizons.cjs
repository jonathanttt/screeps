'use strict'
// Retrospective only. No positions, outcomes or deadlines enter player code.
const {read,income}=require('./engine/score.cjs')
const {measures}=require('../v22/publish.cjs')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
function sample(d,seats,steps){
  assert(d.complete && d.recorded===d.limit)
  return steps.map(t=>{
    const k=t/50,old=Math.max(0,k-100)
    const f=d.frames[k],base=d.frames[old]
    assert.equal(f.tick,t)
    return seats.map(i=>{
      const g=measures(d.frames,k,i).score
      const net=(income(f,i)-income(base,i))/(t-base.tick)
      return {score:g,forecast:g+(d.limit-t)*net}
    })
  })
}
function winner(row,key){
  const top=Math.max(...row.map(r=>r[key]))
  return row.filter(r=>r[key]===top).length===1?row.findIndex(r=>r[key]===top):-1
}
function summarize(groups,steps){
  const counts=steps.slice(0,-1).map(t=>({tick:t,score:0,forecast:0,survived:0,n:0}))
  for(const runs of groups){
    const mean=runs[0].map((seats,k)=>seats.map((_,i)=>{
      const value=name=>runs.reduce((s,run)=>s+run[k][i][name],0)/runs.length
      return {score:value('score'),forecast:value('forecast')}
    }))
    const final=winner(mean.at(-1),'score')
    if(final<0)continue
    for(const [i,c] of counts.entries()){
      c.n++
      for(const key of ['score','forecast'])if(winner(mean[i],key)===final)c[key]++
      // How many eventual winners would we keep by only retaining the top two?
      const values=mean[i].map(r=>r.score)
      if(values.filter(g=>g>values[final]).length<2)c.survived++
    }
  }
  return counts
}
function league(group,steps,four=false){
  const base=four?path.join(__dirname,'four'):__dirname
  const dir=four?base:path.join(base,'engine')
  const rows=fs.readdirSync(base).filter(f=>f.startsWith(group+'-')&&f.endsWith('.lock.json')||f===group+'.lock.json').flatMap(f=>JSON.parse(fs.readFileSync(path.join(base,f))))
  const maps=new Map(),games=[]
  for(const j of rows){
    const filename=path.join(dir,'results',j.id+'.json.gz')
    if(!fs.existsSync(filename))continue
    const d=read(filename)
    assert.deepEqual(d.league.normalized,j.normalized)
    const run=sample(d,d.roles,steps)
    games.push([run])
    const key=j.seed+'-'+j.normalized.join()
    if(!maps.has(key))maps.set(key,[])
    maps.get(key).push(run)
  }
  const paired=[...maps.values()].filter(g=>g.length===(four?4:2))
  return {byGame:summarize(games,steps),byMap:summarize(paired,steps)}
}
function historical(){
  const groups=[],steps=[5000,10000,15000,20000,30000,40000,50000,60000,70000]
  for(const {seed,rotation} of require('../v22/protocol.json').maps){
    const files=['O','P','V22'].map(name=>path.join(__dirname,'../v22/results',[name,seed,rotation,70000].join('-')+'.json.gz'))
    if(!files.every(f=>fs.existsSync(f)))continue
    const scores=files.map(file=>{
      const d=read(file)
      const i=d.players.findIndex(x=>x.version==='V21.A')
      assert(i>=0)
      return sample(d,[i],steps).map(s=>s[0])
    })
    groups.push([steps.map((t,k)=>scores.map(s=>s[k]))])
  }
  return summarize(groups,steps)
}
if(require.main===module){
  const short=[2000,3000,5000,7500,10000]
  const mid=[...short,12500,15000,17500,20000]
  const report={long:historical(),train:league('train',short),challenge:league('challenge',mid,true)}
  if(process.argv.includes('--write'))fs.writeFileSync(path.join(__dirname,'horizons.json'),JSON.stringify(report,null,2)+'\n')
  for(const [label,rows] of Object.entries({long:report.long,train:report.train.byMap,four:report.challenge.byGame}))
    console.log(label,rows.map(r=>[r.tick,r.score,r.forecast,r.survived,r.n].join('/')).join(' '))
}
module.exports={winner,summarize,sample,league,historical}
