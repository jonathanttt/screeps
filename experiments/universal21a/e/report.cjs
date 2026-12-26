'use strict'
// Admission is handled by pack/audit. Read the public manifest without
// requiring the lab engine or a copy of a private match directory.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
function metrics(r,who,t=r.n){
  const j=r.players.findIndex(p=>p.version===who)
  const f=t===r.n?null:r.splits.find(f=>f.tick===t)
  if(t!==r.n)assert(f,'missing split '+t)
  const s=f?f.scores[j]:r.players[j].stats,c=f?f.cost[j]:r.cost[j]
  const home=s.harvest-s.remoteHarvest
  const supply=home+s.returned
  const identified=c.spawn+c.build+c.repair+c.tower+c.upgrade
  return {...c,towers:r.staff[j].towers,home,supply,identified,other:supply-identified,remote:s.remoteHarvest,
    returned:s.returned,hits:s.hitsTaken,retreats:s.retreats,
    assisted:c.upgrade-c.usedWork,missed:c.rangeWork-c.usedWork}
}
function total(rows){
  const result={}
  for(const row of rows)for(const [k,v] of Object.entries(row))result[k]=(result[k]||0)+v
  return result
}
function summarize({rounds,patrol=[]}){
  const outcome={}
  const paired=[]
  for(const d of rounds.filter(r=>r.variant==='D')){
    const e=rounds.find(r=>r.variant==='E'&&r.i===d.i&&r.seed===d.seed)
    if(!e)continue
    assert.equal(e.remoteHash,d.remoteHash)
    const seat=r=>r.players.map(p=>[p.version,p.room,p.spawn])
    assert.deepEqual(seat(d),seat(e))
    paired.push({seed:d.seed,i:d.i,D:metrics(d,'V21.A'),E:metrics(e,'V21.A'),VD:metrics(d,'V10'),VE:metrics(e,'V10')})
  }
  for(const k of ['D','E','VD','VE'])outcome[k]=total(paired.map(row=>row[k]))
  const count=(a,b,key='upgrade')=>paired.filter(r=>r[a][key]>r[b][key]).length
  const plays=[]
  for(const r of patrol){
    const e=rounds.find(m=>m.variant==='E'&&m.seed===r.seed&&m.i===r.i)
    if(!e)continue
    const {victim,first,attacks,kills}=r.patrolData
    const who=r.players[victim].version
    const base=metrics(e,who,6000),s=metrics(r,who)
    const change=(m,k)=>metrics(m,who,6000)[k]-metrics(m,who,4000)[k]
    const window=(m)=>({return:change(m,'returned'),upgrade:change(m,'upgrade')})
    plays.push({variant:r.variant,seed:r.seed,who,first,attacks,kills,
       returned:s.returned,upgrade:s.upgrade,baseReturn:base.returned,baseUpgrade:base.upgrade,
       trial:window(r),control:window(e)})
  }
  for(const v of ['P','R','T']){
    const m=plays.filter(p=>p.variant===v)
    outcome[v]={n:m.length,...total(m.map(p=>({attacks:p.attacks,kills:p.kills,
      returned:p.trial.return,upgrade:p.trial.upgrade,controlReturn:p.control.return,controlUpgrade:p.control.upgrade})))}
  }
  return {...outcome,n:paired.length,dWins:count('D','VD'),eWins:count('E','VE'),better:count('E','D'),
    winsReturn:count('E','VE','returned'),flips:paired.filter(r=>r.D.upgrade<=r.VD.upgrade&&r.E.upgrade>r.VE.upgrade).length,
    lost:paired.filter(r=>r.D.upgrade>r.VD.upgrade&&r.E.upgrade<=r.VE.upgrade).length,
    results:paired.map(r=>[r.seed,r.i,r.D.upgrade,r.VD.upgrade,r.E.upgrade,r.VE.upgrade]),plays}
}
if(require.main===module){
 const dir=process.argv[2]||path.join(__dirname,'scratch','preview')
 console.log(JSON.stringify(summarize(JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))))))
}
module.exports={metrics,total,summarize}
