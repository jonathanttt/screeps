'use strict'
// Compare at a fixed horizon. Do not extrapolate old runs past the final tick.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const assert=require('node:assert/strict')
const {gitHash}=require('../../v13/pack.cjs')
const need=200+45000+135000+405000
const sum=xs=>xs.reduce((n,x)=>n+x,0)
const load=f=>JSON.parse(fs.readFileSync(f))
const within=([x,y],[a,b],r)=>Math.max(Math.abs(x-a),Math.abs(y-b))<=r
const value=(s,k)=>s?.[k]??0
const inventory=s=>s?s.bank+s.stored+s.carried+(s.warehouse||0):300
function ledger(a,s){
  const diff=k=>s[k]-value(a,k)
  const home=diff('harvested')-diff('remoteHarvest'),remote=diff('remoteHarvest'),returned=diff('returned')
  const stockChange=inventory(s)-inventory(a)
  const spawn=diff('spent'),build=diff('build'),repair=diff('repair'),up=diff('upgrades')
  // The engine can regenerate Spawn energy and carries dropped or unobserved
  // resources between intervals. No causal label for this signed balance.
  const residual=home+remote-up-spawn-build-repair-stockChange
  return {home,remote,returned,spawn,build,repair,up,stockChange,residual}
}
function report(r,i,t,from,version,group){
  const p=r.players[i],ctrl=r.controllers[p.room],sources=r.coords[p.room]
  const frames=r.frames.filter(f=>f.tick>from&&f.tick<=t&&f.tick%50===0)
  assert.equal(frames.length,(t-from)/50)
  let previous=from?r.frames.find(f=>f.tick===from).scores[i]:null
  const s=frames.at(-1).scores[i],balance=ledger(previous,s)
  let mineDecay=0,otherDecay=0,remoteDecay=0
  let noGain=0,noWorker=0,idleWithPile=0,station=0,empty=0,minePile=0,ctrlPile=0,gap=0,longest=0
  for(const f of frames){
    const room=f.rooms[p.room],now=f.scores[i]
    const workers=room.dots.filter(d=>d[0]===3&&d[4]===i)
    const near=workers.filter(d=>within(d.slice(1),ctrl,3))
    const ctl=sum(room.piles.filter(d=>within(d,ctrl,3)).map(d=>d[2]))
    station+=near.length
    empty+=near.filter(d=>d[3]===0).length
    ctrlPile+=ctl
    // Instantaneous proxy from snapshots, not an exact integral of decay.
    for(const [x,y,n] of room.piles){
      if(sources.some(pt=>within([x,y],pt,1)))mineDecay+=Math.ceil(n/1000)
      else otherDecay+=Math.ceil(n/1000)
    }
    for(const [,,n] of f.rooms[p.target].piles)remoteDecay+=Math.ceil(n/1000)
    minePile+=sum(room.piles.filter(d=>sources.some(pt=>within(d,pt,1))).map(d=>d[2]))
    if(!workers.length)noWorker++
    if(value(previous,'upgrades')===now.upgrades){
      noGain++
      longest=Math.max(longest,gap+=50)
      if(!near.length&&ctl>0)idleWithPile++
    }else gap=0
    previous=now
  }
  const q=frames.length,round=x=>Math.round(x*100)/100
  return {group,seed:r.seed,side:i?'SE':'NW',version,from,to:t,
    rcl3:p.milestones.rcl3,rcl4:p.milestones.rcl4,rcl5:p.milestones.rcl5??null,
    under30000:Number(p.milestones.rcl5!=null&&p.milestones.rcl5<30000),...balance,
    toRcl5:Math.max(0,need-s.upgrades),ticksNoGain:50*noGain,longestGap:longest,
    noWorkerSamples:noWorker,idleWithPileSamples:idleWithPile,
    workersInRange:round(station/q),emptyPct:station?round(100*empty/station):null,
    mineDecayRate:round(mineDecay/q),otherHomeDecayRate:round(otherDecay/q),externalDecayRate:round(remoteDecay/q),
    avgMineGround:round(minePile/q),avgControllerGround:round(ctrlPile/q)}
}
function run(root,early=false){
  const out=[]
  function add(r,v,g,limit){
    for(const i of [0,1]){
      for(const [a,b] of [[0,25000],[0,30000],[25000,30000]])
        if(b<=limit)out.push(report(r,i,b,a,v,g))
      if(g==='blind'){
        const start=Math.ceil(r.players[i].milestones.rcl4/50)*50
        const stop=start+10000
        assert(stop<=r.end&&(!r.players[i].milestones.rcl5||r.players[i].milestones.rcl5>stop))
        out.push(report(r,i,stop,start,v,'after4'))
      }
    }
  }
  const archive=load(path.join(root,'v14/manifest.json'))
  for(const [seed,d] of Object.entries(archive))for(const version of ['v13range','v14']){
    const m=d[version]
    if(!m)continue
    const binary=fs.readFileSync(path.join(root,version==='v14'?'v14':'v13',path.basename(m.path)))
    assert.equal(gitHash(binary),m.hash)
    const r=JSON.parse(z.gunzipSync(binary))
    assert.equal(r.seed,+seed)
    add(r,version==='v14'?'v14b':version,d.v13range?'historical':'blind',25000)
  }
  for(const seed of [906579,269994])for(const version of ['v14b','v15']){
    const dir=path.join(__dirname,'../runs',version+'-'+seed,'results')
    let r
    if(early)r=require('../pack.cjs').compact(load(path.join(dir,'preview',seed+'-open.json')))
    else{
      const m=load(path.join(root,'v15/manifest.json'))[seed][version]
      const bin=fs.readFileSync(path.join(root,'v15',path.basename(m.path)))
      assert.equal(gitHash(bin),m.hash)
      r=JSON.parse(z.gunzipSync(bin))
    }
    assert.equal(r.seed,seed);assert.equal(r.variant,version)
    add(r,version,'paired',30000)
  }
  assert.equal(out.length,80)
  const csv=[Object.keys(out[0]).join(','),...out.map(row=>Object.values(row).join(','))].join('\n')+'\n'
  const after=out.filter(o=>o.group==='after4')
  assert.equal(after.length,20)
  assert.equal(after.filter(o=>o.under30000).length,5)
  if(!early){
    const file=path.join(__dirname,'economy.csv')
    if(process.argv.includes('--write'))fs.writeFileSync(file,csv)
    else assert.equal(fs.readFileSync(file,'utf8').replaceAll('\r\n','\n'),csv)
  }
  return out
}
if(require.main===module)console.log(run(process.argv[2],process.argv.includes('--preview')).length,'budget windows checked')
module.exports={ledger,report,run}
