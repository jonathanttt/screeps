'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {plan}=require('./convert-plan.cjs'),{file}=require('./convert-run.cjs')
const {summarize}=require('./convert-report.cjs')
const survey=require('./conversion-results.json')
const sum=b=>Object.values(b).reduce((n,x)=>n+x,0)
function balance(start,end,s){
  const crossing=(end.in||0)-(end.out||0)
  const stock=end.cash-start.cash,floor=sum(end.ground)-sum(start.ground)
  const erosion=sum(end.decay)
  const correction=crossing-s.delivered
  // A change in ground energy is NOT a second decay charge. Positive residual
  // means an unobserved sink. It includes boundary timing and estimation errors.
  const residual=s.net+correction-stock-floor-erosion-s.upgrades
  const account={crossing,correction,stock,floor,erosion,residual}
  assert(Object.values(account).every(Number.isFinite))
  return account
}
function collect(partial){
  const out=[]
  for(const slot of [3500,8000]){
    const specs=[...plan(slot),...plan(slot,'Flow'),...plan(slot,'Sweep')]
    for(const g of survey){
      const start=g.series.find(s=>s.tick===slot),cp=g.checkpoints.find(c=>c.tick===slot)
      const jobs=specs.filter(p=>p.index===g.index)
      assert(jobs.length===(slot===3500?7:8))
      const rows=[],traffic={}
      for(const p of jobs){
        const name=file(p.index,slot,p.arm)
        if(partial&&!fs.existsSync(name))continue
        assert.equal(p.digest,cp.digest)
        assert.equal(p.seed,g.seed)
        assert.equal(p.home,g.home)
        const raw=JSON.parse(fs.readFileSync(name)),a=summarize(raw,p)
        if(rows.length)assert.equal(a.initial,rows[0].initial)
        if(a.traffic){
          const t=a.traffic
          assert(t.entries>=t.bounces&&t.cargo>=t.back&&t.moves>=t.cleared)
          if(a.arm!=='Return')assert.equal(t.moves,0)
          traffic[a.arm]=raw.edge?{...t,edge:raw.edge}:t
        }
        const accounting=balance(start,raw.sample.at(-1),a.stats)
        rows.push({arm:a.arm,code:a.code,initial:a.initial,trigger:a.trigger,bids:a.bids,omitted:a.omitted,
          ...a.stats,...accounting,workerCost:a.staff.u})
      }
      if(!rows.length)continue
      const controls=rows.filter(r=>['Base','Repeat'].includes(r.arm))
      if(controls.length===2)assert.equal(controls[0].code,controls[1].code)
      out.push({home:g.home,index:g.index,slot,seed:g.seed,digest:cp.digest,expected:jobs.length,rows,traffic})
    }
  }
  return out
}
// Same map and same home in a DIFFERENT match. This removes home geometry
// from the contrast but does not hold attacks or neighbour identities fixed.
function rotation(){
  const {read}=require('../engine/score.cjs'),{validate}=require('../four/publish.cjs')
  const {file}=require('./pursuit.cjs'),{side}=require('./greed-report.cjs')
  const grouped=new Map()
  for(const j of require('./pursuit-Long-lock.json')){
    const d=validate(j,read(file(j.id)),true),f=d.frames.at(-1)
    assert.equal(f.tick,20000)
    for(const [i,p] of d.players.entries()){
      const a=side(d,i,20000),home=d.rooms[p.room],id=d.seed+'/'+home
      const row=grouped.get(id)||{seed:d.seed,home,terrain:j.terrain,players:[]}
      assert.deepEqual(row.terrain,j.terrain)
      const {inbound,outbound,transit}=f.flow[i]
      const {player,net,score,delivered,upgrades,local,spawn,build,repair,tower,lost,unspent}=a
      const privateHome=unspent-transit
      assert(privateHome>=0)
      row.players.push({player,match:j.id,net,score,delivered,upgrades,local,spawn,build,repair,tower,lost,
        privateHome,crossing:inbound-outbound,gap:net-upgrades})
      grouped.set(id,row)
    }
  }
  assert.equal(grouped.size,8)
  for(const row of grouped.values()){
    assert.deepEqual(row.players.map(x=>x.player).sort(),['Dividend','Harbor','Long','Pace'])
    row.players.sort((a,b)=>b.score-a.score)
  }
  return [...grouped.values()]
}
if(require.main===module){
  const partial=process.argv.includes('--partial')
  const runs=collect(partial),seats=rotation()
  if(!partial)assert.equal(runs.reduce((n,g)=>n+g.rows.length,0),30)
  for(const g of runs)for(const r of g.rows)
    console.log(g.home,g.slot,r.arm,r.net,r.correction,r.stock,r.floor,r.erosion,r.residual,r.upgrades,r.lost)
  const target=path.join(__dirname,'convert-account.json')
  if(fs.existsSync(target)){
    const prev=JSON.parse(fs.readFileSync(target,'utf8'))
    assert.deepEqual(seats,prev.seats,'Unexpected change to past match data')
    for(const g of prev.runs){
      const same=runs.find(x=>x.index===g.index&&x.slot===g.slot)
      for(const r of g.rows)assert.deepEqual(r,same?.rows.find(x=>x.arm===r.arm),'Missing or changed result')
      for(const [arm,t] of Object.entries(g.traffic||{}))assert.deepEqual(t,same.traffic[arm])
    }
  }
  fs.writeFileSync(target,JSON.stringify({runs,seats})+'\n')
}
module.exports={collect,rotation,balance}
