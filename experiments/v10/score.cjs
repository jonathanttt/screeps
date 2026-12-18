'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {parse,prepare}=require('./duel.cjs'),sha=s=>require('node:crypto').createHash('sha256').update(s).digest('hex')
function score(id,limit){
  const {seed,mode}=parse(id),[a,b]=mode.split('-')
  assert.notEqual(a,b)
  const races=[id,[seed,b,a].join('-')].map(name=>{
    const file=path.join(__dirname,'runs','duel-'+name+'-'+limit,'results',name+'.json')
    const r=JSON.parse(fs.readFileSync(file,'utf8'))
    assert.equal(r.id,name)
    assert.equal(r.seed,seed)
    assert.equal(r.limit,limit)
    const exp=prepare(seed,r.mode)
    assert.deepEqual(exp.world.terrain,r.terrain)
    assert.equal(r.end,r.frames.at(-1).tick)
    assert(r.end===limit||r.players.every(p=>p.milestones.rcl5))
    for(const [i,p] of r.players.entries()){
      assert.equal(p.policy,name.split('-')[i+1])
      assert.equal(p.policy,r.mode.split('-')[i])
      assert.deepEqual(r.moduleHashes[i],Object.fromEntries(Object.entries(exp.modules[i]).map(([k,v])=>[k,sha(v)])))
    }
    return r
  })
  const common=Math.min(...races.map(r=>r.end))
  const ticks=new Set(races[1].frames.map(f=>f.tick))
  const t=races[0].frames.filter(f=>f.tick<=common&&ticks.has(f.tick)).at(-1).tick
  const rows=races.flatMap(r=>r.players.map((p,i)=>{
    const s=r.frames.find(f=>f.tick===t).scores[i]
    return {id:r.id,side:p.name,policy:p.policy,upgrades:s.upgrades,returned:s.returned,
      centralHarvest:s.byRoom?.W2N2??0,centralTicks:s.centralTicks??0,
      switched:s.decision?.switchTick??null,reason:s.decision?.reason??null,
      rcl5:p.milestones.rcl5??null}
  }))
  const windows=[]
  for(const r of races){
    const f=new Map(r.frames.map(x=>[x.tick,x.scores]))
    for(let end=500;end<=t;end+=500){
      const prev=f.get(end-500)||[{},{}]
      const scores=f.get(end)
      if(!scores)throw Error('missing window')
      for(const [i,s] of scores.entries()){
        const old=prev[i],delta=k=>(s[k]||0)-(old[k]||0)
        const centralHarvest=(s.byRoom?.W2N2||0)-(old.byRoom?.W2N2||0)
        windows.push({id:r.id,side:r.players[i].name,policy:r.players[i].policy,end,
          centralHarvest,otherHarvest:delta('remoteHarvest')-centralHarvest,
          returned:delta('returned'),upgrades:delta('upgrades')})
      }
    }
  }
  const complete=rows.every(r=>r.rcl5!==null)
  const pairs=['West','East'].map(side=>{
    const x=rows.find(p=>p.policy===a&&p.side===side),y=rows.find(p=>p.policy===b&&p.side===side)
    return {side,upgradeLead:x.upgrades-y.upgrades,ticksSaved:complete?y.rcl5-x.rcl5:null}
  })
  return {seed,atTick:t,firstPolicy:a,otherPolicy:b,rows,pairs,windows,
    meanTicksSaved:complete?(pairs[0].ticksSaved+pairs[1].ticksSaved)/2:null}
}
if(require.main===module)console.log(JSON.stringify(score(process.argv[2],Number(process.argv[3]||70000)),null,2))
module.exports={score}
