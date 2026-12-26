'use strict'
// Summarize either the engine results or the public gzip replays.
// Pair by seed and rotation before averaging. Never substitute a patrol game.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib'),assert=require('node:assert/strict')
const seeds=[717435,506978,673934]
function rows(publicDir){
  const manifest=publicDir&&JSON.parse(fs.readFileSync(path.join(publicDir,'manifest.json')))
  const out=[]
  for(const seed of seeds)for(let i=0;i<3;i++){
    const runs=[]
    const original=seeds.indexOf(seed)===i
    for(const variant of (original?'CDG':'CD')){
      const file=publicDir?path.join(publicDir,manifest.rounds.find(m=>m.variant===variant&&m.seed===seed&&m.i===i).file)
        :path.join(__dirname,'results',[variant,seed,i,12000].join('-')+'.json')
      if(!fs.existsSync(file))continue
      const raw=fs.readFileSync(file)
      const r=JSON.parse(publicDir?z.gunzipSync(raw):raw)
      assert.deepEqual([r.seed,r.rotation,r.variant,r.limit,r.pressure],[seed,i,variant,12000,false])
      const who=name=>r.players.findIndex(p=>p.version===name)
      const k=who('V21.A'),o=who('V10')
      const pair=r.pairs.find(p=>[p.a,p.b].includes(k)&&[p.a,p.b].includes(o))
      const read=j=>{
        const s=r.players[j].stats,flow=r.flow[j]
        return {...flow,home:s.harvest-s.remoteHarvest,returned:s.returned,upgrades:s.upgrades,switches:s.switches,
          unclassified:flow.residual-flow.ground-flow.decay-flow.spent-flow.taken+flow.poached}
      }
      const a=read(k),b=read(o)
      const m=r.frames.flatMap(f=>f.fleetD)
      Object.assign(a,{
        harvestWins:+(a.harvested>b.harvested),returnWins:+(a.returned>b.returned),upgradeWins:+(a.upgrades>b.upgrades),
        bonus:+r.frames.some(f=>f.choice?.options?.some(line=>line.denial>0)),overlap:+!!pair.mineTicks,sameTicks:pair.sameTicks,
        lines:m.length,short:m.filter(line=>line.capacity<line.goal).length,
        blocked:r.frames.filter(f=>f.choice?.gain>0&&f.choice?.gain<=f.choice?.toll).length
      })
      if(variant==='G'){
        a.gateTicks=r.gate.ticks
        a.triggered=+(r.gate.ticks>0)
      }
      runs.push({variant,a,b,h:read(who('V18.C')),seats:r.players.map(p=>[p.version,p.room,...p.spawn,p.version==='V21.A'?null:p.hash])})
    }
    if(runs[0]?.variant==='C'&&runs[1]?.variant==='D'){
      const [c,d,g]=runs
      if(g)assert.deepEqual(c.seats,g.seats)
      assert.deepEqual(c.seats,d.seats)
      out.push({seed,i,original,G:g?.a,VG:g?.b,C:c.a,D:d.a,VC:c.b,VD:d.b,HC:c.h,HD:d.h})
    }
  }
  return out
}
function summarize(data){
  const result={n:data.length}
  for(const key of ['C','D','VC','VD','HC','HD','G','VG']){
    const total=result[key]={}
    for(const row of data)for(const [k,v] of Object.entries(row[key]||{}))total[k]=(total[k]||0)+v
  }
  for(const k of ['harvested','returned','upgrades']){
    result[k]=data.filter(row=>row.D[k]>row.C[k]).length
    result[k+'Flip']=data.filter(row=>row.D[k]>row.VD[k]&&row.C[k]<=row.VC[k]).length
    result[k+'Lost']=data.filter(row=>row.D[k]<=row.VD[k]&&row.C[k]>row.VC[k]).length
  }
  return result
}
if(require.main===module){
  const data=rows(process.argv.find((s,i)=>i>1&&!s.startsWith('--')))
  if(process.argv.includes('--detail'))for(const r of data)console.log(r.seed,r.i,...['C','VC','D','VD','G','VG'].filter(k=>r[k]).map(k=>[r[k].harvested,r[k].returned,r[k].upgrades,r[k].home,r[k].switches].join('/')))
  console.log(JSON.stringify({original:summarize(data.filter(r=>r.original)),rotated:summarize(data.filter(r=>!r.original)),all:summarize(data)}))
}
module.exports={rows,summarize}
