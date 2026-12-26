'use strict'
// Historical V21.E/F only. No simulation, fitting or utility weights.
// Usage: node g/drivers.cjs [path/to/v21f/manifest.json]
// "unresolved" reconciles the energy proxy to point gains. It is NOT a
// loss estimate: stocks, passive inflows, carries and floor stock are omitted.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const seeds=[717435,506978,673934],ends=[3000,6000,9000,12000]
const items=['home','returned','homeCars','remoteCars','upgraderSpawn','otherSpawn','build','repair','tower','unresolved']
const keys=[...items,'upgrade','u','nonU']
const map=(names,fn)=>Object.fromEntries(names.map(k=>[k,fn(k)]))
const sum=(rows,k)=>rows.reduce((n,row)=>n+row[k],0)
const combine=rows=>map(keys,k=>sum(rows,k))
const diff=(a,b)=>map(keys,k=>a[k]-b[k])
const net=x=>items.reduce((n,k,i)=>n+(i<2?1:-1)*(x[k]??0),0)
const candidate='V21.A'
function readRaw(){
  const rounds=[],patrol=[]
  for(const variant of 'EFPTHV')for(const [seat,seed] of seeds.entries()){
    const peaceful='EF'.includes(variant),n=peaceful?12000:6000
    for(const i of peaceful?[0,1,2]:[seat]){
      const file=path.join(__dirname,variant==='E'?'../e/results':'../f/results',[variant,seed,i,n].join('-')+'.json')
      const r=JSON.parse(fs.readFileSync(file))
      assert.deepEqual([r.variant,r.seed,r.rotation,r.limit,r.engine,r.pressure],[variant,seed,i,n,'4.4.3',!peaceful])
      const splits=r.frames.filter(f=>f.tick===4000||ends.includes(f.tick)).map(({tick,cost,scores})=>({tick,cost,scores}))
      const list=peaceful?rounds:patrol
      list.push({variant,seed,i,n,splits,players:r.players,patrolData:r.patrolData})
    }
  }
  return {rounds,patrol}
}
function snapshot(r,version,tick){
  const i=r.players.findIndex(p=>p.version===version)
  const f=r.splits.find(s=>s.tick===tick)
  assert(i>=0&&f,'missing player or split')
  const s=f.scores[i],c=f.cost[i]
  assert.equal(c.upgrade,s.upgrades)
  assert.equal(c.cars,c.homeCars+c.remoteCars)
  if(tick===r.n)assert.deepEqual(s,r.players[i].stats)
  const x={home:s.harvest-s.remoteHarvest,returned:s.returned,homeCars:c.homeCars,
    remoteCars:c.remoteCars,upgraderSpawn:c.upgraderSpawn,otherSpawn:c.spawn-c.cars-c.upgraderSpawn,
    build:c.build,repair:c.repair,tower:c.tower,upgrade:c.upgrade,u:c.usedWork,nonU:c.upgrade-c.usedWork}
  for(const v of Object.values(x))assert(Number.isSafeInteger(v)&&v>=0)
  x.unresolved=net(x)-x.upgrade
  return x
}
// Upgrade change equals the sum of the signed bridge entries. The
// profession split is an independent view of that SAME upgrade change.
function signed(a,b){
  const x=diff(a,b)
  for(const k of items.slice(2))x[k]=-x[k]||0
  assert.equal(items.reduce((n,k)=>n+x[k],0),x.upgrade)
  assert.equal(x.u+x.nonU,x.upgrade)
  return x
}
function bridge(pairs,a,b){
  const scores=pairs.map(r=>signed(r[a][3],r[b][3]))
  const total=combine(scores)
  const cumulative=ends.map((t,j)=>combine(pairs.map(r=>signed(r[a][j],r[b][j]))))
  const segments=cumulative.map((x,j)=>j?diff(x,cumulative[j-1]):x)
  assert.deepEqual(combine(segments),total)
  const bySeed=map(seeds,s=>combine(scores.filter((_,j)=>pairs[j].seed===s)))
  const omitted=seeds.map(s=>total.upgrade-bySeed[s].upgrade)
  const seats=pairs.map(({seed,i},j)=>({seed,i,...scores[j]}))
  return {total,segments,bySeed,omitted,seats}
}
function compare(r,b){
  const seat=x=>x.players.map(p=>[p.version,p.room,p.spawn])
  assert.deepEqual(seat(r),seat(b))
}
function summarize({rounds,patrol}=readRaw()){
  const find=(list,v,seed,i)=>{
    const matches=list.filter(r=>r.seed===seed&&r.i===i&&r.variant===v)
    assert.equal(matches.length,1,'missing/duplicate '+[v,seed,i])
    return matches[0]
  }
  const labels={E:candidate,F:candidate,VE:'V10',VF:'V10'}
  const pairs=seeds.flatMap(seed=>[0,1,2].map(i=>{
    const r=map(['E','F'],v=>find(rounds,v,seed,i))
    compare(r.E,r.F)
    assert.equal(r.E.n,12000);assert.equal(r.F.n,12000)
    return {seed,i,...map(Object.keys(labels),k=>ends.map(t=>snapshot(r[k.at(-1)],labels[k],t)))}
  }))
  const totals=map(Object.keys(labels),k=>combine(pairs.map(r=>r[k][3])))
  const pressure=map(['P','T','H','V'],variant=>{
    const rows=seeds.map((seed,i)=>{
      const r=find(patrol,variant,seed,i),b=find(rounds,'F',seed,i)
      const {victim,power,attacks,kills,damage}=r.patrolData
      compare(r,b)
      const who=r.players[victim].version
      assert.equal(who,'PH'.includes(variant)?candidate:'V10')
      assert.equal(power,'PT'.includes(variant)?1:3)
      assert.equal(r.n,6000)
      const before=x=>snapshot(x,who,4000)
      const interval=x=>diff(snapshot(x,who,6000),before(x))
      const trial=interval(r),base=interval(b)
      assert.deepEqual(before(r),before(b),'different pre-patrol baseline at tick 4000')
      return {seed,i,baseUpgrade:base.upgrade,upgrade:trial.upgrade,lostUpgrade:base.upgrade-trial.upgrade,
        baseReturned:base.returned,returned:trial.returned,lostReturned:base.returned-trial.returned,
        preUpgradeDiff:before(r).upgrade-before(b).upgrade,preReturnDiff:before(r).returned-before(b).returned,
        attacks,damage,kills}
    })
    return {...map(Object.keys(rows[0]).slice(2),k=>sum(rows,k)),seats:rows}
  })
  return {seeds,ends,items,totals,bridge:{FE:bridge(pairs,'F','E'),FV:bridge(pairs,'F','VF'),EV:bridge(pairs,'E','VE')},pressure}
}
if(require.main===module)console.log(JSON.stringify(summarize(process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2])):undefined)))
module.exports={summarize,readRaw,items,signed,snapshot}
