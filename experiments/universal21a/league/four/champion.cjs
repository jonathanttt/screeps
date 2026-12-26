'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {match,hash}=require('./map.cjs')

// Selection on the eight-map field, followed by a separate four-map final.
// Always expose the repeat result next to the winner, including failed repeats.
function choose(challenge,defend){
  assert.equal(challenge.group,'challenge')
  assert.equal(defend.group,'defend')
  assert.equal(challenge.maps.length,8)
  assert.equal(defend.maps.length,4)
  assert.equal(new Set([...challenge.maps,...defend.maps].map(m=>m.seed)).size,12)
  const finalists=challenge.table.filter(r=>r.version!=='Counter+').slice(0,2).map(r=>r.version)
  assert.deepEqual(defend.table.map(r=>r.version).sort(),[...finalists,'Counter+','O'].sort())
  const [top,next]=defend.table
  const primary=challenge.table[0].version
  const verdict=top.score>next.score?'winner':'tied'
  return {version:top.version,verdict,selectionWinner:primary,
    repeated:top.version===primary&&challenge.clear&&defend.clear,
    score:top.score,lead:top.score/next.score-1,wins:top.wins,worstGap:top.worst,tailIncome:top.tail,
    strongestIncome:top.tail>Math.max(...defend.table.slice(1).map(x=>x.tail))}
}
function build(version,home,job){
  assert(/^[WE]\d+[NS]\d+$/.test(home))
  const r=match(job.seed,job.rotation,job.versions)
  const index=job.versions.indexOf(version)
  assert(index>=0)
  assert.deepEqual(r.league.normalized,job.normalized)
  const seat=r.league.roles[index],room=r.world.rooms[r.players[seat].room]
  const m=Object.fromEntries(Object.entries(r.modules[seat]).map(([k,s])=>[k,s.replaceAll(room,home)]))
  const normalized=Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(home,'*')]))
  assert.equal(hash(normalized),job.normalized[index])
  return m
}
function save(){
  const result=choose(require('./challenge.json'),require('./defend.json'))
  const job=require('./defend.lock.json')[0]
  const report={...result,program:job.normalized[job.versions.indexOf(result.version)]}
  if(result.verdict==='winner'){
    const dest=path.join(__dirname,'scratch','winner.json')
    fs.mkdirSync(path.dirname(dest),{recursive:true})
    // Local benchmark package only. No Steam, account or WORLD operation.
    const modules=build(result.version,'W2N2',job)
    fs.writeFileSync(dest,JSON.stringify({home:'W2N2',report,modules})+'\n')
  }
  fs.writeFileSync(path.join(__dirname,'champion.json'),JSON.stringify(report,null,2)+'\n')
  console.log(report)
}
if(require.main===module)save()
module.exports={choose,build,save}
