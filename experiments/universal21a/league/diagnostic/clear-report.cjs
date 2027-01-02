'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {paired,game}=require('./greed-report.cjs'),{file}=require('./pursuit.cjs')
const previous=require('./greed-results.json').rows
const lock=v=>require('./pursuit-'+v+'-lock.json')
function report(partial=false){
  const roster=lock('Clear')
  assert.deepEqual(roster.map(j=>j.index).sort(),[0,1,2,3,4,5,6,7])
  const rows=[]
  for(const j of roster){
    for(const variant of ['Long','Greed'])paired(lock(variant).find(v=>v.index===j.index),j)
    if(partial&&!fs.existsSync(file(j.id)))continue
    const prior=previous.find(x=>x.index===j.index)
    const g=game(j),final=g.snapshots.at(-1)
    const delta={}
    for(const v of ['base','greed']){
      const p=prior[v]
      assert.equal(p.seed,j.seed)
      assert.equal(p.home,j.home)
      const old=p.snapshots.at(-1).self
      delta[old.player]=Object.fromEntries(['upgrades','score','net','delivered','lost','tail'].map(k=>[k,final.self[k]-old[k]]))
    }
    rows.push({index:j.index,seed:j.seed,home:j.home,edge:g.edge,opponent:final.rivals[0].player,
      pct:final.pct,win:final.win,clear:final.clear,self:final.self,delta})
  }
  const totals={completed:rows.length,wins:rows.filter(r=>r.win).length,plus20:rows.filter(r=>r.clear).length}
  if(!partial){
    assert.equal(rows.length,8)
    fs.writeFileSync(path.join(__dirname,'clear-results.json'),JSON.stringify({totals,rows})+'\n')
  }
  return {totals,rows}
}
if(require.main===module){
  const {totals,rows}=report(process.argv.includes('--partial'))
  for(const r of rows)console.log(r.index,r.home,r.opponent,r.pct.toFixed(1),r.edge.observed,r.delta)
  console.log(totals)
}
module.exports={report}
