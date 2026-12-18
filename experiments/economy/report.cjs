'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {gzipSync,gunzipSync}=require('node:zlib')
const {createHash}=require('node:crypto')
const {prepare,policies}=require('./plan.cjs')
const {render}=require('./page.cjs')
const dir=id=>path.join(__dirname,'runs',id,'results')
const digest=s=>createHash('sha256').update(s).digest('hex')
function validate(r,planned){
  assert.equal(r.id,r.seed+'-'+r.mode)
  assert.equal(r.limit,70000)
  assert.equal(r.players.length,2)
  assert.equal(r.end,Math.min(r.limit,Math.max(50000,...r.players.map(p=>p.milestones.rcl5||Infinity))))
  assert.deepEqual(r.moduleHashes,planned.modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,digest(v)]))))
  for(const k of ['rooms','terrain','coords','controllers'])assert.deepEqual(r[k],planned.world[k])
  assert.equal(r.frames.at(-1).tick,r.end)
  let time=0
  for(const f of r.frames){
    assert(f.tick>time&&f.tick-time<=50)
    time=f.tick
    assert.equal(f.rooms.length,9)
    for(const s of f.scores){
      assert.equal(s.tick,time)
      assert.equal(s.remoteHarvest,Object.values(s.byRoom).reduce((a,b)=>a+b,0))
      assert.equal(s.mine0+s.mine1,s.remoteHarvest)
      assert.equal(s.upgrades,[0,0,200,45200,180200,585200,1800200,5445200][s.rcl]+s.progress)
    }
  }
  for(const [i,p] of r.players.entries()){
    for(let n=2;n<=5;n++)assert.equal(r.frames.find(f=>f.scores[i].rcl>=n)?.tick,p.milestones['rcl'+n])
    for(const k of ['returned','remoteHarvest','upgrades','reserveTicks','trips','spent','harvested','rcl'])assert.equal(p.stats[k],r.frames.at(-1).scores[i][k])
    if(p.decision?.switchTick)assert(p.decision.switchTick<=r.end)
  }
}
const frameAt=(r,t)=>{const f=r.frames.find(f=>f.tick===t);assert(f,'Missing T'+t+' in '+r.id);return f}
const sumAt=(r,t,k)=>t>0?frameAt(r,t).scores.reduce((a,s)=>a+s[k],0):0
function csv(rows){
  return rows.map(row=>row.map(value=>String(value??'')).join(',')).join('\n')+'\n'
}
function build(runs,preview=false,thin=false){
  const horizon=preview?Math.floor(Math.min(...runs.map(r=>r.end))/500)*500:50000
  const data={seed:runs[0].seed,runs:[],gzip:{},preview,horizon,step:thin?500:50}
  const rows=[['seed','policy','side','end','rcl3','rcl4','rcl5','firstReservation','switchTick','trigger','commonTick','upgrades','returned','remoteHarvest','centerHarvest','edgeHarvest','reserveTicks','spent','lastWindowUpgrades','lastWindowReturned']]
  for(const r of runs){
    assert.equal(r.seed,data.seed)
    const sum={parts:frameAt(r,horizon).scores.map(s=>s.upgrades),upgrades:sumAt(r,horizon,'upgrades'),returned:sumAt(r,horizon,'returned'),window:sumAt(r,horizon,'upgrades')-sumAt(r,horizon-10000,'upgrades')}
    const series=r.frames.filter(f=>f.tick<=horizon&&f.tick%500===0)
      .map(f=>[f.tick,...f.scores.map(s=>s.upgrades),...f.scores.map(s=>s.returned)])
    data.runs.push({id:r.id,seed:r.seed,mode:r.mode,end:r.end,limit:r.limit,players:r.players,sum,series})
    r.players.forEach((p,i)=>{
      const {milestones:m,decision:d}=p,s=frameAt(r,horizon).scores[i]
      const before=horizon>10000?frameAt(r,horizon-10000).scores[i]:null
      const center=s.byRoom.W2N2||0
      rows.push([r.seed,r.mode,p.name,r.end,m.rcl3,m.rcl4,m.rcl5,m.reserved,d?.switchTick,d?.reason,horizon,s.upgrades,s.returned,s.remoteHarvest,center,s.remoteHarvest-center,s.reserveTicks,s.spent,s.upgrades-(before?.upgrades||0),s.returned-(before?.returned||0)])
    })
    const keep=new Set([1,r.end,...r.players.flatMap(p=>Object.values(p.milestones)),...r.contest.map(k=>k.first)])
    const frames=thin?r.frames.filter(f=>!(f.tick%500)||keep.has(f.tick)):r.frames
    const input=Buffer.from(JSON.stringify({...r,frames}))
    const gzip=gzipSync(input,{level:preview?2:7})
    assert(gunzipSync(gzip).equals(input))
    data.gzip[r.id]=gzip.toString('base64')
  }
  data.csv=csv(rows)
  return data
}
function report(seed=11989,out=path.join(__dirname,'runs','report'),thin=false){
  const runs=policies.map(mode=>{
    const id=seed+'-'+mode,r=JSON.parse(fs.readFileSync(path.join(dir(id),id+'.json'),'utf8'))
    assert.equal(id,r.id)
    validate(r,prepare(seed,mode))
    return r
  })
  const data=build(runs,false,thin)
  fs.mkdirSync(out,{recursive:true})
  fs.writeFileSync(path.join(out,'screeps-economy.html'),render(data))
  fs.writeFileSync(path.join(out,'screeps-economy.csv'),data.csv)
  const trend=[['seed','mode','side','tick','upgrades','returned','central','edge','spent','rcl','reserveTicks']]
  for(const r of runs)for(const f of r.frames)if(f.tick%500===0)f.scores.forEach((s,i)=>trend.push([seed,r.mode,r.players[i].name,f.tick,s.upgrades,s.returned,s.byRoom.W2N2||0,s.remoteHarvest-(s.byRoom.W2N2||0),s.spent,s.rcl,s.reserveTicks]))
  fs.writeFileSync(path.join(out,'growth.csv'),csv(trend))
  console.log(data.csv)
  return data
}
if(require.main===module)report(+(process.argv[2]||11989),process.argv[3],process.argv[4]==='--thin')
module.exports={report,build,validate,dir}
