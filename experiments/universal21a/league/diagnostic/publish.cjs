'use strict'
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict')
const {load,scene}=require('../four/publish.cjs')
const {collect}=require('./events.cjs')
const {audit}=require('./report.cjs')
const {createHash}=require('node:crypto')
const file=p=>path.join(__dirname,p)
function publish(worktree){
  const dest=path.resolve(worktree,'v22','diagnostic')
  fs.mkdirSync(dest,{recursive:true})
  assert(fs.existsSync(path.join(dest,'../four/paint.js')))
  const overview=collect()
  const out=[]
  for(const [i,j] of require('./plan.json').entries()){
    const row=overview.rows[i]
    if(row.status!=='complete')continue
    const d=load(j,__dirname),g=scene(d),sum=audit(d,j)
    const bytes=zlib.gzipSync(JSON.stringify(g),{level:4})
    const sha=createHash('sha256').update(bytes).digest('hex')
    const {events,...metrics}=row
    out.push({...metrics,sha,orders:events.escorts,incidents:events.episodes,
      rcl3:sum.rcl3,ext:sum.extensions,score:sum.score,deaths:sum.allPressure.deaths,lateDeaths:sum.late.deaths})
    fs.writeFileSync(path.join(dest,row.name+'.bin'),bytes)
  }
  const manifest=path.join(dest,'data.json')
  if(fs.existsSync(manifest))for(const old of JSON.parse(fs.readFileSync(manifest)).out){
    assert.equal(out.find(v=>v.name===old.name)?.sha,old.sha)
  }
  const optional=n=>fs.existsSync(file(n))?JSON.parse(fs.readFileSync(file(n))):null
  const trial=optional('expansion-results.json')
  const expansion={seeds:[...new Set(require('./expansion-lock.json').map(j=>j.seed))],maps:trial?.maps,passed:trial?.passed}
  const investment=optional('reinvest-results.json')
  const investmentSeeds=[...new Set(require('./reinvest-lock.json').map(j=>j.seed))]
  const growthReport=optional('growth-results.json')
  const growth={seeds:[...new Set(require('./growth-lock.json').map(j=>j.seed))],maps:growthReport?.maps,passed:growthReport?.passed}
  const profile=optional('../../v22/pressure/lab/cpu-results.json')
  const guard=optional('../../v22/pressure/guard-results.json')
  const gate=optional('../../v22/pressure/gate-results.json')
  if(gate)for(const name of ['traffic','rally']){
    const group=optional('../../v22/pressure/'+name+'-results.json')
    if(group){
      assert.deepEqual(group.schedule,gate.schedule)
      for(const key of ['war','seen','fresh','peace','rows'])gate[key].push(...group[key])
    }
  }
  const dispatch=optional('../../v22/pressure/dispatch-results.json')
  const joint=optional('joint-results.json')
  const jointDraw=optional('joint-lock.json')
  const results=joint?.rows.map(({seed,rotation,seat,version,growth,tail,delivered,upgrades,survival})=>
    ({seed,rotation,seat,version,growth,tail,delivered,upgrades,lost:-survival}))
  const data={out,dispatch,joint:jointDraw&&{seeds:[...new Set(jointDraw.map(j=>j.seed))],maps:joint?.maps,results},gate,guard,profile,growth,expansion,investmentSeeds,investment:investment&&{maps:investment.maps,repeat:investment.repeat},screen:optional('selected.json')?.table,check:optional('sensitivity.json'),
    verdict:optional('verdict.json')?.maps,variation:optional('variation.json'),
    repeats:optional('observations.json')?.repeats||optional('comparison.json')?.repeats}
  data.blind=optional('../../v22/pressure/blind-results.json')
  data.quarters=optional('joint-quarters.json')
  data.coverage=['joint','captain','lease','crown','atlas','picket','wing','masters','dividend','lifeline','landing','succession','harbor','pace','anchor'].flatMap(key=>{
    const digest=optional(key+'-coverage.json')
    return digest?[{key,...digest}]:[]
  })
  const lease=optional('lease-results.json')
  data.lease=lease&&{maps:lease.maps,repeat:lease.repeat}
  data.split=optional('../../v22/pressure/split-results.json')
  const captain=optional('captain-results.json')
  data.seats=['captain','joint','growth','reinvest','expansion','challenge','lease','defend','crown','atlas','picket','wing','masters','dividend','lifeline','landing','succession','harbor','pace','anchor'].flatMap(k=>optional(k+'-seats.json')||[])
  const champion=optional('../four/champion.json')
  if(champion){
    const defense=optional('../four/defend.json'),selection=optional('../four/challenge.json')
    const {program,...summary}=champion
    assert.deepEqual(summary,require('../four/champion.cjs').choose(selection,defense))
    data.league={summary,defense:defense.table,selection:selection.table}
  }
  data.trials=['crown','atlas','picket','wing','masters','dividend','lifeline','landing','succession','harbor','pace','anchor'].flatMap(key=>{
    const result=optional(key+'-results.json'),steps=optional(key+'-quarters.json')
    if(!result||!steps)return []
    assert.equal(steps.length,32)
    const overall=result.maps[0].table.map(({version})=>{
      const entries=result.rows.filter(r=>r.version===version)
      assert.equal(entries.length,8)
      const wins=entries.filter(r=>result.rows.every(t=>t.seed!==r.seed||t.rotation!==r.rotation||t===r||r.growth>t.growth)).length
      const avg=key=>entries.reduce((sum,r)=>sum+r[key],0)/entries.length
      return {version,wins,score:avg('growth'),tail:avg('tail'),delivery:avg('delivered'),lost:-avg('survival')}
    }).sort((a,b)=>b.score-a.score)
    const hits=optional(key+'-interruptions.json')
    const incidents=hits&&{summary:hits.summary,byVersion:hits.byVersion,rows:hits.rows.filter(r=>r.dry)}
    const review=key==='wing'?optional('wing-review.json'):null
    const openings=key==='lifeline'?require('./lifeline-opening.json'):null
    const supply=key==='lifeline'?result.rows.filter(r=>r.supplyAudit).map(r=>{
      const {room}=steps.find(x=>x.seed===r.seed&&x.seat===r.seat)
      const parent=result.rows.find(x=>x.seed===r.seed&&x.seat===r.seat&&x.version==='Dividend')
      assert.equal(r.version,'Lifeline')
      const opening=openings.find(o=>o.seed===r.seed&&o.seat===r.seat)
      assert.equal(opening.end.score,r.growth-parent.growth)
      assert.equal(opening.home,room)
      assert.equal(opening.rotation,r.rotation)
      return {...r.supplyAudit,seed:r.seed,room,rotation:r.rotation,opening,delta:r.growth-parent.growth,
        upgrades:r.upgrades-parent.upgrades,net:r.tail-parent.tail}
    }):undefined
    const crossings=key==='landing'?result.rows.map(({seed,rotation,version,seat,crossing,truckSpend,delivered,growth,tail})=>{
      const {room}=steps.find(x=>x.seed===seed&&x.seat===seat)
      return {seed,rotation,room,version,truckSpend,delivered,growth,tail,...crossing}
    }):undefined
    const anchor=key==='anchor'?require('./anchor-review.json'):undefined
    const mining=key==='pace'?require('./pace-fronts.json'):undefined
    const sizes=key==='pace'?result.rows.filter(r=>r.pace).map(r=>{
      const p=result.rows.find(x=>x.seed===r.seed&&x.seat===r.seat&&x.version==='Harbor')
      const delta=k=>r[k]-p[k]
      return {seed:r.seed,seat:r.seat,rotation:r.rotation,reference:p.rotation,orders:r.pace,
        growth:delta('growth'),net:delta('tail'),back:delta('delivered'),truck:delta('truckSpend'),lost:-delta('survival')}
    }):undefined
    const audits=key==='harbor'?require('./harbor-review.json'):undefined
    const alerts=key==='harbor'?result.rows.filter(r=>r.alert).map(({seed,seat,rotation,alert,lanes,vsOld})=>({seed,seat,rotation,alert,lanes,vsOld})):undefined
    const handovers=['harbor','succession'].includes(key)?result.rows.filter(r=>r.version===result.maps[0].table[3].version).map(r=>{
      const p=result.rows.find(t=>t.seed===r.seed&&t.seat===r.seat&&t.version==='Lifeline')
      const change=k=>r[k]-p[k]
      return {seed:r.seed,seat:r.seat,rotation:r.rotation,reference:p.rotation,first:r.renew.first,
        bought:r.renew.advanced,del:change('delivered'),cost:change('truckSpend'),score:change('growth'),net:change('tail')}
    }):undefined
    const fleet=['landing','lifeline','succession','harbor'].includes(key)?optional(key+'-fleet.json'):null
    return [{key,maps:result.maps,steps,repeat:result.repeat,byTwenty:result.byTwenty,incidents,review,overall,supply,crossings,fleet,handovers,alerts,audits,sizes,mining,anchor}]
  })
  const recovery=optional('relief-results.json')
  if(recovery){
    const rows=recovery.rows.filter(r=>r.version==='Relief').map(r=>{
      const {seed,rotation,home,trigger,held,starts,longest,post8,army8,spend8,growth,tail,base,divergence}=r
      assert.equal(base.version,'Corsair')
      return {seed,rotation,home,trigger,held,starts,longest,post8,army8,spend8,growth,tail,base,divergence}
    })
    assert.equal(rows.length,8)
    data.relief={rows,rescued:recovery.rescued}
    const bench=optional('relief-bench-results.json'),supply=optional('relief-supply-results.json')
    if(bench&&supply){
      assert.deepEqual(bench.fixture,supply.fixture)
      assert.equal(bench.engine,supply.engine)
      const results=[...bench.rows,...supply.rows]
      assert.equal(results.length,16)
      assert.equal(new Set(results.map(r=>[r.rep,r.version,r.load].join('-'))).size,16)
      data.relief.bench=results.map(r=>({
        version:r.version,load:r.load,rep:r.rep,first:r.firstUpgrade,upgrades:r.upgrades,
        bids:r.births.filter(b=>b.role==='bid').length,
        repairs:r.births.filter(b=>b.relief).length,assigned:r.state?.assigned||0
      }))
    }
  }
  const {summarize}=require('./fronts.cjs')
  data.fronts=[]
  const groups=['challenge','lease','defend','crown','atlas','picket','wing','masters','dividend','lifeline','landing','succession','harbor','pace','anchor']
  for(const group of ['explore',...groups]){
    const maps=data.seats.filter(r=>(groups.includes(r.study)?r.study:'explore')===group)
    if(!maps.length)continue
    const {data:sets,...scores}=summarize(maps)
    for(const [i,r]of sets.entries())maps[i].fronts=r.seats.map(s=>({neighbors:s.neighbors,solo:s.solo,selected:s.selected}))
    data.fronts.push({group,...scores})
  }
  data.long=optional('long-results.json')
  data.outpost=optional('outpost-results.json')
  data.pursuit=optional('pursuit-results.json')
  data.reach=optional('reach-results.json')
  data.patrolStart=optional('watch-start.json')
  data.gapWatch=optional('watch-gap.json')
  data.fieldWatch=optional('watch-field.json')
  data.volley=optional('volley-results.json')
  data.patrol=optional('watch-results.json')
  data.openingAnchor=optional('anchor-opening-results.json')
  data.paceHistory=optional('pace-history.json')
  data.muster=optional('muster-results.json')
  data.post=optional('post-summary.json')
  data.control=optional('control-results.json')
  data.fork=optional('fork-results.json')
  data.captain=captain&&{maps:captain.maps,repeat:captain.repeat}
  fs.writeFileSync(manifest,JSON.stringify(data)+'\n')
  for(const f of ['index.html','compare.js','fork-view.js','reach-view.js','pursuit-view.js','outpost-view.js','long-view.js','watch-view.js','control-view.js','muster-view.js'])fs.copyFileSync(file(f),path.join(dest,f))
  console.log('Replays',out.map(r=>r.name),'screen',!!data.screen,'final',!!data.verdict)
}
if(require.main===module)publish(process.argv[2])
module.exports={publish}
