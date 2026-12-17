const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const crypto=require('node:crypto')
const names=['v1','near2','near3']
const quotas=require('./strategies/economy.json')
for(const name of names.slice(1)){
  const q=quotas[name]
  assert(q.length===2 && q.every(n=>Number.isInteger(n)&&n>=0) && q[0]+q[1]===5)
}
function prepare(modules,name){
  const baseHash=crypto.createHash('sha256').update(JSON.stringify(modules)).digest('hex')
  const quota=quotas[name]
  if(quota){
    const marker="if (creep.memory.role === 'energyMiner' && isSafe) {"
    const code=modules['source.manager']
    assert.equal(code.split(marker).length,2)
    // Only insert the quota check in the miner branch. Early harvesters keep their original rules.
    modules['source.manager']=code.replace(marker,marker+`
                const limit = ${JSON.stringify(quota)}[sortedSources.indexOf(sourceData)];
                const miners = sourceData.assignedCreeps.filter(name =>
                    Game.creeps[name] && Game.creeps[name].memory.role === 'energyMiner');
                if (miners.length >= limit) continue;`)
  }
  const rows=['tick,nearAssigned,farAssigned,nearPresent,farPresent,nearHarvest,farHarvest,nearMinerHarvest,farMinerHarvest,nearEnergy,farEnergy,buildPoints']
  let full=0,inPosition=0,build=0
  const mined=[0,0],specialist=[0,0],dry=[0,0],combos={}
  const expected=quota||[5,0]
  const minerIds=new Set()
  function record(tick,C,objects,mem,events,coords){
    const sources=coords.map(([x,y])=>objects.find(o=>o.type==='source'&&o.x===x&&o.y===y))
    const miners=objects.filter(o=>o.type==='creep'&&!o.spawning&&mem.creeps?.[o.name]?.role==='energyMiner')
    for(const m of miners)minerIds.add(m._id)
    const assigned=sources.map(s=>miners.filter(m=>mem.creeps[m.name].sourceId===s._id).length)
    const present=sources.map(s=>miners.filter(m=>Math.max(Math.abs(m.x-s.x),Math.abs(m.y-s.y))<=1).length)
    if(miners.length===5){
      full++
      const k=assigned.join('/')
      combos[k]=(combos[k]||0)+1
      if(present.every((n,i)=>n===expected[i]))inPosition++
    }
    for(const {event,data,objectId} of events){
      if(event===C.EVENT_BUILD)build+=data.amount
      if(event!==C.EVENT_HARVEST)continue
      const i=sources.findIndex(s=>s._id===data.targetId)
      assert(i>=0)
      mined[i]+=data.amount
      if(minerIds.has(objectId))specialist[i]+=data.amount
    }
    sources.forEach((s,i)=>{
      assert.equal(s.invaderHarvested||0,mined[i])
      if(s.energy===0)dry[i]++
    })
    rows.push([tick,...assigned,...present,...mined,...specialist,...sources.map(s=>s.energy),build].join(','))
  }
  function finish(result,root){
    assert.equal(result.stats.harvested,mined[0]+mined[1])
    fs.writeFileSync(path.join(root,result.id+'-sources.csv'),rows.join('\n')+'\n')
    return {baseHash,quota,full,combos,inPosition,mined,specialist,dry,build}
  }
  return {record,finish}
}
module.exports={names,prepare}
if(require.main===module){
  process.chdir(__dirname)
  const ticks=Number(process.argv[2]||5000)
  assert(Number.isSafeInteger(ticks)&&ticks>=500&&ticks<=50000)
  const root=path.join('mining-results',new Date().toISOString().replace(/[:.]/g,'-'))
  fs.mkdirSync(root,{recursive:true})
  fs.mkdirSync('server',{recursive:true})
  console.log(root)
  const job=name=>new Promise((ok,fail)=>{
    const proc=require('node:child_process').spawn(process.execPath,['--no-node-snapshot','bench.cjs','v1','plain',ticks,root,name],{stdio:'inherit',windowsHide:true})
    proc.on('error',fail)
    proc.on('exit',code=>code===0?ok():fail(Error(name+' failed: '+code)))
  })
  Promise.all(names.map(job)).then(()=>require('./mining-report.cjs')(root)).catch(e=>{console.error(e);process.exitCode=1})
}
