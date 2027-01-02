'use strict'
// Do not pool these deliberately difficult starting positions with a full
// rotation. The legacy engine's "candidate" can be the first player. All
// strategy-specific telemetry below is indexed by the tested league seat.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const zlib=require('node:zlib'),crypto=require('node:crypto')
const {validate}=require('../four/publish.cjs'),{read}=require('../engine/score.cjs')
const {sample}=require('./reach-report.cjs'),{file}=require('./pursuit.cjs')
const {hardSeats}=require('./guard-report.cjs'),{paired}=require('./greed-report.cjs')
const {collectRecord}=require('./return-screen.cjs')
const digest=b=>crypto.createHash('sha256').update(b).digest('hex')
function opening(d,i){
  const f=d.frames[0]
  assert.equal(f.tick,1)
  return {...require('../../v22/publish.cjs').measures(d.frames,0,i),net:require('../engine/score.cjs').income(f,i),
    mined:f.scores[i].remoteHarvest,lost:0}
}
function accountDelay(d,orders){
  const q=d.delayed
  assert(Number.isInteger(q.ticks)&&q.ticks>=0&&q.ticks<=d.recorded-6000)
  if(q.ticks)assert(Number.isInteger(q.first)&&q.first>6000&&q.first+q.ticks<=d.recorded+1)
  else assert.equal(q.first,null)
  for(const counts of [q.skipped,q.spentOn]){
    assert(Object.values(counts).every(n=>Number.isInteger(n)&&n>0))
    assert.equal(Object.values(counts).reduce((n,v)=>n+v,0),q.ticks)
  }
  for(const [role,n] of Object.entries(q.spentOn))if(role!=='wait')
    assert(n<=orders.filter(o=>o.role===role&&o.tick>=q.first).length)
  return q
}
function run(j,dir,record,label=''){
  assert(['','check1'].includes(label))
  const s=j.seat,d=validate(j,record??read(file(j.id)),true)
  assert.equal(s,j.roles[3])
  assert.equal(d.players[s].version,j.variant)
  assert.equal(d.recorded,20000)
  assert.equal(d.engine,'4.4.3')
  assert.deepEqual(d.players.map(p=>p.hash),j.hashes)
  const game=collectRecord(j,d),orders=d.pursuit.orders,frames=d.frames
  const rv=orders.filter(o=>o.role==='rv')
  assert(rv.every(o=>o.cost===650))
  const big=orders.filter(o=>o.role==='intercept'&&o.cost>=700)
  function at(cond){return frames.find(f=>cond(f.ledger[s]))?.tick??null}
  const milestones={ext4:at(l=>l.extensionValue>=12000),ext8:at(l=>l.extensionValue>=24000),
    tower:at(l=>l.towerValue>0),large:big[0]?.tick??null,claim:rv[0]?.tick??null,
    reserve:d.players[s].milestones.reserve??null}
  const totals=game.stages.at(-1)
  const {seed,rooms,terrain,coords,controllers,players}=d
  const film={seed,rooms,terrain,coords,controllers,players:players.map(({version,room,spawn})=>({version,room,spawn})),
    frames:frames.map((f,k)=>{
      const {tick,creeps,holders,structures}=f
      const rows=players.map((p,i)=>{
        const row=k?sample(d,i,k*50):opening(d,i)
        const q=f.ledger[i]
        const data=[row.score,row.upgrades,row.delivered,row.net,row.military,f.scores[i].reserve,q.liquid,
          q.extensionValue/3000,q.towerValue/5000,row.mined,row.lost,(q.creepValue+q.spawningValue)/2,q.builtValue/2,row.spawn]
        assert.equal(data[0],data[1]+data[6]+data[11]+data[12])
        assert(data.every(Number.isFinite))
        return data
      })
      return {tick,creeps,structures,holders,active:f.switchI.league[s].active||[],rows}
    })}
  const last=film.frames.at(-1).rows[s]
  const end=film.frames.at(-1).rows
  const rival=end.map((_,i)=>i).filter(i=>i!==s).sort((a,b)=>end[b][0]-end[a][0])[0]
  const gap=i=>last[i]-end[rival][i]
  const split={upgrade:gap(1),liquid:gap(6),creeps:gap(11),structures:gap(12)}
  assert.equal(Object.values(split).reduce((x,y)=>x+y),game.result.score)
  assert.equal(players[rival].version,game.result.opponent)
  const expense=orders.filter(o=>o.charter)
  const paid=expense.reduce((n,o)=>n+o.cost,0)
  if(['Charter','Dry','DryWindow','Itinerary','Berth','Tap','Beacon','Circuit','NetCarry'].includes(j.variant)){
    const c=d.charter
    assert.equal(c.seat,s)
    assert.deepEqual(c.missions.map(o=>[o.tick,o.target]),expense.filter(o=>o.role==='rv').map(o=>[o.tick,o.target]))
    assert.equal(c.actions,c.missions.reduce((n,o)=>n+o.actions,0))
    assert(c.actions<=last[5])
    assert(c.checked>=c.bids&&c.bids>=c.selected&&c.selected>=expense.length)
  }
  const result={index:j.index,home:j.home,seed,variant:j.variant,seat:s,code:j.hashes[s],milestones,
    final:totals,spawn:last[13],split,rival:game.result.opponent,margin:100*game.result.score/(totals.score-game.result.score),
    rivalScore:totals.score-game.result.score,tail:(totals.net-game.stages.at(-2).net)/5000,
    large:big.length,claims:rv.length,actions:last[5],liquid:last[6],towers:last[8],
    charter:d.charter&&{...d.charter,paid,orders:expense.map(({tick,target,role,cost,charter})=>({tick,target,role,cost,charter}))}}
  if(['Charter','Dry','DryWindow','Itinerary','Berth','Tap','Beacon','Circuit','NetCarry'].includes(j.variant)){
    const sums={}
    for(const o of orders)sums[o.role]=(sums[o.role]||0)+o.cost
    assert.equal(Object.values(sums).reduce((a,b)=>a+b,0),last[13])
    const final=d.homeMeter?.at(-1)
    if(final)assert.equal(final.tick,d.recorded)
    else assert(j.variant==='Charter'&&j.index===1)
    result.accounts={byRole:sums,estimated:final?.decayEstimate??null,
      stages:[5000,10000,15000,20000].map(t=>{
        const a=film.frames[t/50].rows[s],p=d.homeMeter?.find(x=>x.tick===t)
        return {tick:t,score:a[0],up:a[1],delivered:a[2],net:a[3],liquid:a[6],spawn:a[13],
          car:orders.filter(o=>o.tick<=t&&o.role==='c').reduce((n,o)=>n+o.cost,0),
          rc:orders.filter(o=>o.tick<=t&&o.role==='rc').reduce((n,o)=>n+o.cost,0),
          mine:p?.decayEstimate.mine??null,ctrl:p?.decayEstimate.ctrl??null}
      })}
  }
  if(j.variant==='DryWindow')result.delayed=accountDelay(d,orders)
  assert.equal(last[0],totals.score)
  assert.equal(last[3],totals.net)
  assert.equal(totals.score-game.result.score,Math.max(...film.frames.at(-1).rows.filter((_,i)=>i!==s).map(q=>q[0])))
  assert.equal(game.stages.at(-2).t,15000)
  if(dir){
    const bytes=zlib.gzipSync(JSON.stringify(film),{level:7})
    const name=j.variant.toLowerCase()+'-'+j.index+(label?'-'+label:'')+'.bin'
    fs.writeFileSync(path.join(dir,name),bytes)
    result.replay={file:name,sha:digest(bytes)}
  }
  return result
}
function build(variants,folder,extra=false,sites=false,pressure=false,carry=false,branches=false){
  const dir=folder&&path.resolve(folder,'v22/capital')
  if(dir)fs.mkdirSync(dir,{recursive:true})
  const sets=variants.map(v=>require('./pursuit-'+v+'-lock.json'))
  const rows=hardSeats().map(i=>{
    const games=sets.map(list=>list.find(j=>j.index===i))
    for(const g of games.slice(1))paired(games[0],g)
    return games.map(j=>run(j,dir))
  })
  const summary=variants.map((v,n)=>{
    const games=rows.map(r=>r[n])
    return {version:v,wins:games.filter(g=>g.margin>0).length,goal:games.filter(g=>g.final.score>=1.2*g.rivalScore).length,
      worst:Math.min(...games.map(g=>g.margin)),score:games.reduce((n,g)=>n+g.final.score,0)/games.length}
  })
  const report={summary,rows}
  if(variants.includes('DryWindow')){
    report.rotation=require('./rotation-results.json')
    assert.equal(report.rotation.length,96)
    report.matchups=require('./league-gap.cjs').breakdown(report.rotation)
    const exposure=require('./exposure-results.json')
    assert.equal(exposure.length,report.matchups.length)
    for(const [n,g] of report.matchups.entries()){
      const h=exposure[n]
      for(const k of ['index','v','rival'])assert.equal(h[k],g[k])
      assert.equal(h.total,h.fields.reduce((s,x)=>s+x.output,0))
      g.field=h.fields[0]
    }
    for(const group of rows){
      const base=group.find(g=>g.variant==='Dry'),w=group.find(g=>g.variant==='DryWindow')
      const load=g=>read(file(sets[variants.indexOf(g.variant)].find(j=>j.index===g.index).id))
      const {order,sample}=require('./replica.cjs').drift(load(base),load(w),w.seat)
      w.diverged={order:order?.tick??null,sample:sample?.tick??null}
    }
  }
  const forkData=path.join(__dirname,'yield-results.json')
  if(variants.includes('Charter')&&fs.existsSync(forkData)){
    report.forks=JSON.parse(fs.readFileSync(forkData,'utf8'))
    for(const f of report.forks){
      const game=rows.flat().find(o=>o.variant==='Charter'&&o.index===f.index)
      assert.equal(f.seed,game.seed)
      assert.equal(f.seat,game.seat)
      assert.equal(f.home,game.home)
      assert.equal(f.rows[0].code,game.code)
    }
  }
  const clockFile=path.join(__dirname,'clock-results.json')
  if(variants.includes('Dry')&&fs.existsSync(clockFile)){
    report.clock=JSON.parse(fs.readFileSync(clockFile,'utf8'))
    for(const test of report.clock.tests){
      const game=rows.flat().find(x=>x.variant==='Charter'&&x.index===test.index)
      const ref=report.forks.find(x=>x.index===test.index)
      assert.equal(test.digest,ref.rows[0].digest)
      if(test.arm==='Base')assert.equal(game.code,test.code)
      if(test.arm==='Dry')assert.equal(rows.flat().find(x=>x.variant==='Dry'&&x.index===test.index).code,test.code)
    }
  }
  if(extra)require('./itinerary-report.cjs').add(report,dir,run)
  if(sites)require('./site-report.cjs').add(report,dir,run)
  if(pressure)require('./signal-report.cjs').add(report,dir,run)
  if(carry)require('./site-report.cjs').addCarry(report,dir,run)
  if(branches){
    const sentry=require('./sentry-report.cjs'),salvage=require('./salvage-report.cjs')
    const retries=require('./slot-repeat.cjs').report()
    report.pier=require('./pier-report.cjs').report()
    report.shifts=[4,3,7].map(i=>require('./shift-report.cjs').report(i))
    report.lastMile=require('./end-leg-report.cjs').report()
    report.arbitration=[3,4,7].map(require('./marshal-report.cjs').report)
    report.branches=[3,4].map(i=>{
      const guards=sentry.report(i),builders=salvage.report(i)
      const parent=report.rows.flat().find(q=>q.index===i&&q.variant==='Charter')
      for(const a of [guards,builders]){
        assert.equal(a.seed,parent.seed)
        assert.equal(a.list[0].code,parent.code)
        assert.equal(a.list[1].code,parent.code)
      }
      const loan=i===4?require('./loan.cjs').report():null
      if(loan)assert.equal(loan.digest,builders.digest)
      const slot=i===4?require('./slot-run.cjs').report():null
      if(slot){
        assert.equal(slot.digest,guards.digest)
        assert.equal(slot.leader,guards.leader)
        assert.deepEqual(slot.baseline,guards.list.find(g=>g.arm==='Medic'))
      }
      const retry=retries.find(a=>a.index===i)
      assert.equal(retry.digest,guards.digest)
      assert.equal(retry.leader,guards.leader)
      return {guards,builders,loan,slot,retry}
    })
  }
  if(dir){
    assert(fs.existsSync(path.join(dir,'../four/paint.js')))
    const template=fs.readFileSync(path.join(__dirname,'capital.html'),'utf8')
    fs.writeFileSync(path.join(dir,'index.html'),template.replace('/*DATA*/null',()=>JSON.stringify(report).replaceAll('<','\\u003c')))
  }
  fs.writeFileSync(path.join(__dirname,'capital-results.json'),JSON.stringify(report)+'\n')
  return report
}
if(require.main===module){
  const list=['Guard','Tempo']
  const branches=process.argv.includes('--branches')
  const carry=branches||process.argv.includes('--carry')
  const pressure=carry||process.argv.includes('--beacon')
  const sites=pressure||process.argv.includes('--site')
  const extra=sites||process.argv.includes('--itinerary')
  const window=extra||process.argv.includes('--window'),dry=window||process.argv.includes('--dry')
  if(dry||process.argv.includes('--charter'))list.push('Charter')
  if(dry)list.push('Dry')
  if(window)list.push('DryWindow')
  console.table(build(list,process.argv[2]&&!process.argv[2].startsWith('--')?process.argv[2]:null,extra,sites,pressure,carry,branches).summary)
}
module.exports={run,build,accountDelay}
