'use strict'
// Run from universal21a once training and all historical 70k trials finish.
// No seed-specific choices. Lock the same finalist for both rounds before
// launching either. A changed program or a winner change stops the batch.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {judge,repeat}=require('./judge.cjs')
const {plan,run}=require('./arena.cjs')
function qualify(){
  const train=[...judge('train',['A','B'],'O'),...judge('train',['C'],'O'),...judge('train',['D'],'O')]
  train.sort((a,b)=>b.margin-a.margin||b.worst-a.worst||a.a.localeCompare(b.a))
  const best=train[0].a
  const baseline=require('../v22/summary.json').find(r=>r.tick===70000)
  assert.equal(baseline.maps.length,10)
  const seniors=baseline.rows.filter(r=>['P','O','V22'].includes(r.player)).sort((a,b)=>b.score-a.score||b.long-a.long)
  assert.equal(seniors.length,3)
  const b=seniors[0].player
  const hashes=train[0].programs
  const id=['round1','round2'].flatMap(group=>plan(group,[best],b).map(r=>{
    assert.equal(r.normalized[0],hashes[0])
    assert.equal(r.normalized[2],hashes[2])
    return r
  }))
  assert.equal(new Set(id.map(r=>r.normalized.join(','))).size,1)
  return {best,b,train:train.map(({a,margin,worst,rows,wins})=>({a,margin,worst,wins,rows})),seniors,id}
}
async function main(){
  const choice=qualify(),{best,b}=choice
  console.table(choice.train.map(({a,margin,worst,wins})=>({a,margin,worst,wins})))
  console.log('finalist',best,'incumbent',b)
  const [n,port='39830']=process.argv.slice(2)
  if(!n)return
  const file=path.join(__dirname,'finalists.json')
  if(fs.existsSync(file))assert.deepEqual(JSON.parse(fs.readFileSync(file)),choice)
  else fs.writeFileSync(file,JSON.stringify(choice,null,2)+'\n',{flag:'wx'})
  // Round 2 runs even if the first round fails.
  const rounds=[]
  for(const group of ['round1','round2']){
    await run(group,[best],b,+n,+port)
    rounds.push(judge(group,[best],b)[0])
  }
  const report={rounds,...repeat(...rounds)}
  fs.writeFileSync(path.join(__dirname,'verdict.json'),JSON.stringify(report,null,2)+'\n')
  console.log('repeat',report.repeat)
  console.table(report.combined.rows)
}
if(require.main===module)main().catch(err=>{console.error(err);process.exitCode=1})
module.exports={qualify}
