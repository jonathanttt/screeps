'use strict'
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const {directory,plan} = require('./arena.cjs')
const {read,compare} = require('./engine/score.cjs')
const mean = xs=>xs.reduce((n,x)=>n+x,0)/xs.length
function rank(matches){
  assert(matches.length>0)
  const rows=matches[0].rows.map(({version},i)=>{
    const row={version}
    const values=matches.map(m=>m.rows[i])
    assert(values.every(v=>v.version===version))
    for(const k of ['score','tailIncome','delivered','military','losses','upgrades','storage']){
      assert(values.every(v=>Number.isFinite(v[k])))
      row[k]=mean(values.map(v=>v[k]))
    }
    return row
  })
  const [a,b,c]=rows
  const duelWins=matches.filter(m=>m.scoreGap>0).length
  const wins=matches.filter(m=>m.scoreGap>0 && m.aheadCounter).length
  const gap=a.score-Math.max(b.score,c.score)
  const spread=matches.map(m=>m.rows[0].score-Math.max(...m.rows.slice(1).map(r=>r.score)))
  return {rows,duelWins,wins,gap,margin:mean(spread),worst:Math.min(...spread),
    ahead:wins*2>matches.length && gap>0,
    tailAhead:a.tailIncome>Math.max(b.tailIncome,c.tailIncome)}
}
function judge(group,challengers,b){
  const lock=JSON.parse(fs.readFileSync(path.join(__dirname,[group,...challengers,b].join('-')+'.lock.json')))
  assert.deepEqual(lock,plan(group,challengers,b))
  return challengers.map(a=>{
    const jobs=lock.filter(j=>j.a===a)
    const pairs=[]
    for(let i=0;i<jobs.length;i+=2){
      const legs=jobs.slice(i,i+2).map(job=>{
        const d=read(path.join(directory,job.id+'.json.gz'))
        assert.deepEqual(d.league.normalized,job.normalized)
        assert.deepEqual([d.seed,d.rotation,d.limit,d.league.leg,d.variant+'-'+d.seed+'-'+d.rotation+'-'+d.limit],
          [job.seed,job.rotation,job.ticks,job.leg,job.id])
        return d
      })
      const {legs:_,...pair}=compare(...legs)
      pairs.push(pair)
    }
    const report=rank(pairs)
    return {group,a,b,programs:jobs[0].normalized,pairs,...report,
      qualified:group!=='train' && report.ahead}
  }).sort((x,y)=>y.margin-x.margin||y.worst-x.worst||x.a.localeCompare(y.a))
}
function repeat(first,second){
  assert.deepEqual([first.group,second.group],['round1','round2'])
  assert.deepEqual(first.programs,second.programs)
  assert.equal(new Set([...first.pairs,...second.pairs].map(p=>p.seed)).size,6)
  return {repeat:first.qualified && second.qualified,combined:rank([...first.pairs,...second.pairs])}
}
module.exports={rank,judge,repeat}
if(require.main===module){
  const [group,versions,b]=process.argv.slice(2)
  const pick=g=>judge(g,versions.split(','),b)
  const reports=group==='repeat'?repeat(pick('round1')[0],pick('round2')[0]):pick(group)
  console.log(JSON.stringify(reports,null,2))
}
