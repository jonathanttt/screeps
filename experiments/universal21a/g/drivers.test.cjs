'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {summarize,readRaw,snapshot,signed,items}=require('./drivers.cjs')

test('returned energy crosses the border once and stock residuals can be negative',()=>{
  const stats={harvest:100,remoteHarvest:60,returned:30,upgrades:48}
  const c={spawn:20,cars:10,homeCars:2,remoteCars:8,upgraderSpawn:6,build:3,repair:1,tower:0,upgrade:48,usedWork:40}
  const r={n:3000,splits:[{tick:3000,cost:[c],scores:[stats]}],players:[{version:'V10',stats}]}
  const a=snapshot(r,'V10',3000)
  assert.deepEqual(a,{home:40,returned:30,homeCars:2,remoteCars:8,upgraderSpawn:6,otherSpawn:4,
    build:3,repair:1,tower:0,upgrade:48,u:40,nonU:8,unresolved:-2})
  c.spawn-=4
  c.remoteCars-=4
  c.cars-=4
  c.upgrade=stats.upgrades=52
  const delta=signed(snapshot(r,'V10',3000),a)
  assert.equal(delta.remoteCars,4)
  assert.equal(delta.upgrade,4)
  assert.equal(delta.nonU,4)
  assert.equal(delta.unresolved,0)
  c.cars++
  assert.throws(()=>snapshot(r,'V10',3000))
})

const file=path.resolve(__dirname,'../../../../pages-frontier/v21f/manifest.json')
const packed=fs.existsSync(file)?require(file):null
const raw=fs.existsSync(path.resolve(__dirname,'../f/results/P-717435-0-6000.json'))?readRaw():null
const archive=packed||raw
test('raw engine logs and the public V21.F archive give the same bridge',{skip:!packed||!raw},()=>{
  assert.deepEqual(summarize(raw),summarize(packed))
})
test('nine paired seats reconcile by period, seed, and work role',{skip:!archive},()=>{
  const {totals,bridge,pressure}=summarize(archive)
  assert.deepEqual([totals.E.upgrade,totals.F.upgrade,totals.VE.upgrade,totals.VF.upgrade],[1532523,1468989,1663889,1688542])
  for(const b of Object.values(bridge)){
    assert.equal(b.seats.length,9)
    for(const group of [b.seats,b.segments,Object.values(b.bySeed)]){
      for(const row of group){
        assert.equal(items.reduce((n,k)=>n+row[k],0),row.upgrade)
        assert.equal(row.u+row.nonU,row.upgrade)
      }
      for(const k in b.total)assert.equal(group.reduce((n,row)=>n+row[k],0),b.total[k])
    }
  }
  const x=bridge.FE
  assert.deepEqual(x.segments.map(r=>r.upgrade),[14035,4820,-20124,-62265])
  assert.deepEqual([x.total.returned,x.total.remoteCars,x.total.u,x.total.nonU],[-270846,148300,-496815,433281])
  assert(x.omitted.every(v=>v<0))
  assert.deepEqual(['P','T','H','V'].map(k=>[pressure[k].lostUpgrade,pressure[k].lostReturned,pressure[k].kills]),
    [[25546,38129,0],[36391,40476,0],[24829,39639,0],[42746,46854,0]])
  assert.deepEqual(pressure.H.seats.map((r,i)=>r.upgrade-pressure.V.seats[i].upgrade),[-3502,-4502,10075])
})
test('reject missing, duplicated, mismatched or pre-diverged controls',{skip:!archive},()=>{
  const {rounds,patrol}=archive
  assert.throws(()=>summarize({rounds:rounds.slice(1),patrol}),/missing/)
  assert.throws(()=>summarize({rounds:[...rounds,rounds[0]],patrol}),/duplicate/)
  const p=structuredClone(patrol[0])
  const run=()=>summarize({rounds,patrol:[p,...patrol.slice(1)]})
  const i=p.patrolData.victim
  p.splits.find(s=>s.tick===4000).scores[i].returned++
  assert.throws(run,/pre-patrol/)
  p.players[i].room='elsewhere'
  assert.throws(run,/elsewhere/)
})
