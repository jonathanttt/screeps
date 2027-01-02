'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {game}=require('./greed-report.cjs')
function round(variant){
  assert(['Long','Greed','Clear'].includes(variant))
  const jobs=require('./pursuit-'+variant+'-lock.json')
  const rows=jobs.map(j=>{
    const g=game(j)
    const data=g.snapshots.map(({self,rivals})=>[self,...rivals])
    return {index:j.index,rotation:j.rotation,home:j.home,seed:j.seed,data,growth:g.growth}
  }).sort((a,b)=>a.index-b.index)
  assert.deepEqual(rows.map(r=>r.index),[0,1,2,3,4,5,6,7])
  for(const seed of new Set(rows.map(r=>r.seed)))
    assert.deepEqual(rows.filter(r=>r.seed===seed).map(r=>r.rotation),[0,1,2,3])
  return {variant,rows}
}
if(require.main===module){
  const result=[round('Long')]
  if(process.argv.includes('--greed')||process.argv.includes('--clear'))result.push(round('Greed'))
  if(process.argv.includes('--clear'))result.push(round('Clear'))
  const dest=path.join(__dirname,'long-results.json')
  if(fs.existsSync(dest))assert(JSON.parse(fs.readFileSync(dest)).length<=result.length)
  fs.writeFileSync(dest,JSON.stringify(result)+'\n')
  for(const {variant,rows} of result){
    const pairs=rows.map(r=>r.data.at(-1))
    const won=pairs.filter(([x,y])=>x.score>y.score)
    console.log(variant,won.length,won.filter(([x,y])=>x.score>=1.2*y.score).length)
  }
}
module.exports={round}
