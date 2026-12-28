'use strict'
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const {hash}=require('./lab/base.cjs')
const arms=['Scale','Ready','Restore','Screen','Original']
const extra=['Cover','Alert']
const clocks={standard:{screen:260,raid:540},...require('./micro/timings.json'),peace:{screen:260,raid:540}}
const root=path.join(__dirname,'micro'),scratch=path.join(root,'scratch')
const dest=(arm,trial)=>path.join(root,'results','guard-'+arm+'-'+trial+'.json.gz')
const flag=path.join(scratch,'guard.enabled')
const gateFlag=path.join(scratch,'gate.enabled')
const rangeFlag=path.join(scratch,'range.enabled')
const trafficFlag=path.join(scratch,'traffic.enabled')
const rallyFlag=path.join(scratch,'rally.enabled')
const dispatchFlag=path.join(scratch,'dispatch.enabled')
const blindside=require('./blindside.cjs'),blindFlag=path.join(scratch,'blind.enabled'),blindJobs=blindside.jobs
const additional={dawn:{screen:78,raid:580},noon:{screen:194,raid:650},dusk:{screen:387,raid:562}}
const schedule={...clocks,...additional}
const scenarios={...schedule,...blindside.clocks}
const splitFlag=path.join(scratch,'split.enabled')
const splitJobs=[...Object.keys(blindside.clocks).map(trial=>({arm:'VRelay',trial})),
  ...Object.keys(schedule).flatMap(trial=>['Shield','VRelay'].map(arm=>({arm,trial})))]
const dispatchArms=require('./dispatch.cjs').arms
const dispatchJobs=['early',...Object.keys(schedule).filter(k=>k!=='early')].flatMap(trial=>dispatchArms.map(arm=>({arm,trial})))
const rangeJobs=Object.keys(schedule).map(trial=>({arm:'Range',trial}))
const trafficArms=['Yield4','Yield20']
const rallyArms=['Rally','Rally4']
const rallyJobs=Object.keys(schedule).flatMap(trial=>rallyArms.map(arm=>({arm,trial})))
const trafficJobs=['early',...Object.keys(schedule).filter(t=>t!=='early')].flatMap(trial=>trafficArms.map(arm=>({arm,trial})))
const gateArms=['Original','Alert','Gate']
const gateJobs=['early','standard','middle','late','peace'].map(trial=>({arm:'Gate',trial}))
  .concat(Object.keys(additional).flatMap(trial=>gateArms.map(arm=>({arm,trial}))))
function range(gate){
    const m={...gate}
    const marker="if(threats.length){"
    assert.equal(m.commands.split(marker).length,2)
    m.commands=m.commands.replace(marker,"if(threats.length&&order.order==='flee'){")
    return m
}
function combine(base){
  const alert=require('./guard.cjs').responsive(base)
  return require('./traffic.cjs').apply(range(require('./gate.cjs').apply(alert)),4)
}
// The F phase can spawn a recovery worker inside wartime.run. It needs the
// current roster and bank even if the previous tick closed its budget.
function initRecovery(base){
  const begin="    require('fBudget').begin(spawn,home)\n"
  const war="    const war = status.wartime = require('wartime').run("
  assert.equal(base.hf_main.split(begin).length,2)
  assert.equal(base.hf_main.split(war).length,2)
  return {...base,hf_main:base.hf_main.replace(begin,'').replace(war,begin+war)}
}
function build(arm){
  if(arm==='VRelay')return require('./dispatch.cjs').apply(build('Yield4'),'Relay')
  if(arm==='Shield'||arm==='RallyShield')return blindside.apply(build(arm==='Shield'?'Yield4':'Rally4'))
  if(dispatchArms.includes(arm))return require('./dispatch.cjs').apply(build('Rally4'),arm)
  if(rallyArms.includes(arm)){
    const {m,from}=require('../../league/diagnostic/pool.cjs').template('Rally')
    const {home}=require('./lab/world.cjs')
    const base=Object.fromEntries(Object.entries(m).map(([k,s])=>[k,s.replaceAll(from,home)]))
    const ready=initRecovery(base)
    return arm==='Rally'?ready:combine(ready)
  }
  if(trafficArms.includes(arm))return require('./traffic.cjs').apply(build('Range'),arm==='Yield4'?4:20)
  if(arm==='Range')return range(build('Gate'))
  if(arm==='Gate')return require('./gate.cjs').apply(build('Alert'))
  if(extra.includes(arm)){
    const base=build('Original'),guard=require('./guard.cjs')
    return arm==='Cover'?guard.apply(base,true):guard.responsive(base)
  }
  assert(arms.includes(arm))
  const version=arm==='Original'?'V22':arm==='Scale'?'V22.Scale':'V22.Restore'
  const m=require('./lab/profile.cjs').bind(version,null,require('./lab/world.cjs').home)
  return ['Ready','Screen'].includes(arm)?require('./guard.cjs').apply(m,arm==='Screen'):m
}
const jobs=Object.keys(clocks).flatMap(trial=>arms.map(arm=>({arm,trial})))
const follow=Object.keys(clocks).flatMap(trial=>extra.map(arm=>({arm,trial})))
// Read the actual committed decisions and start-of-tick fleet. A requested
// move is not a transfer. Tower energy only changes in the engine ledger.
function inspect(st,prev,home,user,memory){
  const defense=st.defense,w=st.wartime
  const fleet=[]
  for(const c of prev.values())if(c.room===home&&c.type==='creep'&&c.user===user&&!c.spawning&&
      memory.creeps?.[c.name]?.role==='c'&&c.store?.energy>0)fleet.push(c)
  const action=defense.resupply
  const reason=!defense.deficit?'full':w.transfer===0?'emergency-transfer':
    w.pause?'paused':action?.transfer===0?'transfer':action?.move===0?'move':
    action?'attempt':!fleet.length?'empty':'unassigned'
  return {reason,deficit:defense.deficit,threats:defense.threats,loaded:fleet.length,mode:memory.v22?.mode??memory.v21h.phase,
    ...(defense.dispatch?{dispatch:defense.dispatch}:{})}
}
function read(arm,trial){
  const data=JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(dest(arm,trial))))
  assert.equal(data.variant,arm)
  assert.equal(data.trial,trial)
  assert.deepEqual(data.clock,scenarios[trial])
  assert.equal(data.engine,'4.4.3')
  assert.equal(data.frames.length,900)
  assert.equal(data.performance.cpu.n,900)
  assert.equal(data.scenario,trial==='peace'?'peace':'siege')
  const enemies=data.units.filter(u=>u.side===1)
  for(const role of ['breach','support','screen']){
    const screen=role==='screen'
    const absent=trial==='peace'||data.clock[screen?'screen':'raid']>900
    assert.equal(enemies.filter(u=>u.role===role).length,absent?0:screen?1:4)
  }
  const log=data.frames.flatMap(f=>f.actions.filter(a=>a[1]==='transfer'&&a[2]<0&&data.structures[-a[2]-1][3]==='tower'))
  assert.equal(log.reduce((n,a)=>n+a[3],0),data.summary.towerFill)
  return data
}
function row(data){
  const {summary:s,frames,trial,variant:arm,clock,performance}=data
  const before=frames[clock.raid-2]
  const window=frames.filter(f=>f.tick>=clock.raid&&f.tick<clock.raid+160)
  const missing=window.filter(f=>f.refill.deficit>0)
  const count=reason=>missing.filter(f=>f.refill.reason===reason).length
  const noTower=window.filter(f=>!f.towers.some(t=>t[3]>=10)).length
  return {arm,trial,code:data.code,towers:s.towers.length,loss:s.firstTowerLoss,before:before.towers.map(t=>t[3]),
    beforeFill:before.towerFill,fill:s.towerFill,shots:s.shots,noTower,
    deficit:missing.length,paused:count('paused'),empty:count('empty'),unassigned:count('unassigned'),enRoute:count('move'),
    local:s.local,delivered:s.delivered,upgrades:s.upgrades,spawn:s.spawnCost,stock:s.stock,damage:s.damage,deathCost:s.attackCost,
    deaths:s.attackDeaths,cpu:performance.cpu.mean,cpu95:performance.cpu.p95}
}
function summarize(rows){
  const roster=rows.some(r=>extra.includes(r.arm))?[...arms,...extra]:arms
  const table=roster.map(arm=>{
    const group=rows.filter(r=>r.arm===arm)
    assert.equal(new Set(group.map(r=>r.code)).size,1)
    assert.deepEqual(group.map(r=>r.trial).sort(),Object.keys(clocks).sort())
    const war=group.filter(r=>r.trial!=='peace'),p=group.find(r=>r.trial==='peace')
    const avg=k=>war.reduce((sum,r)=>sum+r[k],0)/war.length
    return {arm,held:war.filter(r=>r.towers===2&&r.loss==null).length,
      upgrades:avg('upgrades'),weakest:Math.min(...war.map(r=>r.upgrades)),damage:avg('damage'),
      delivered:avg('delivered'),deaths:avg('deaths'),stock:avg('stock'),cpu:avg('cpu'),
      peaceUpgrades:p.upgrades,peaceStock:p.stock,peaceDelivered:p.delivered}
  })
  assert.equal(new Set(rows.map(r=>r.code)).size,roster.length)
  const base=table.find(t=>t.arm==='Original')
  const gates=table.filter(t=>['Screen','Ready',...extra].includes(t.arm)).map(t=>({
    arm:t.arm,holdsAll:t.held===Object.keys(clocks).length-1,
    defense:t.damage<=base.damage&&t.deaths<=base.deaths,
    growth:t.upgrades>=base.upgrades&&t.weakest>=base.weakest,
    peace:t.peaceUpgrades>=base.peaceUpgrades&&t.peaceDelivered>=base.peaceDelivered,
    affordable:t.cpu<=20}))
  return {engine:'4.4.3',clocks,table,gates,rows}
}
function report(){
  const code=Object.fromEntries([...arms,...extra].map(arm=>[arm,hash(JSON.stringify(build(arm)))]))
  const rows=[...jobs,...follow].map(({arm,trial})=>{
    const data=read(arm,trial)
    assert.equal(code[arm],data.code)
    return row(data)
  })
  const result=summarize(rows)
  const out=path.join(__dirname,'guard-results.json')
  if(fs.existsSync(out))assert.deepEqual(JSON.parse(fs.readFileSync(out)),result)
  else fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n',{flag:'wx'})
  return result
}
function run(port,arm,trial){
  const log=path.join(scratch,'guard-'+arm+'-'+trial+'.log')
  const resume=require('../../league/engine/resume.cjs')
  for(let i=0;;i++){
    const fd=fs.openSync(log,'a')
    let proc
    try{
      proc=spawnSync(process.execPath,['--no-node-snapshot','run.cjs',arm,port,trial==='peace'?'peace':'siege',trial,'guard'],
        {cwd:root,windowsHide:true,stdio:['ignore',fd,fd]})
    }finally{fs.closeSync(fd)}
    if(resume.again(proc.status,i,dest(arm,trial)))continue
    assert.equal(proc.status,0,log)
    return row(read(arm,trial))
  }
}
function worker(port,max=Infinity,queue=[...jobs,...follow],enabled=flag){
  fs.mkdirSync(scratch,{recursive:true})
  for(const {arm,trial} of queue){
    if(!fs.existsSync(enabled)||max<=0)return
    const file=dest(arm,trial),lock=file+'.claim'
    fs.mkdirSync(path.dirname(file),{recursive:true})
    if(fs.existsSync(file))continue
    try{fs.writeFileSync(lock,String(process.pid),{flag:'wx'})}
    catch(e){if(e.code==='EEXIST')continue;throw e}
    try{
      while(fs.existsSync(enabled)&&os.freemem()<1.35*1024**3)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,10000)
      if(fs.existsSync(file)||!fs.existsSync(enabled))continue
      run(port,arm,trial)
      max--
    }finally{fs.unlinkSync(lock)}
  }
}
function queued(port){
  for(const [enabled,queue] of [[flag,[...jobs,...follow]],[gateFlag,gateJobs],[rangeFlag,rangeJobs],[trafficFlag,trafficJobs],[rallyFlag,rallyJobs],[dispatchFlag,dispatchJobs],[blindFlag,blindJobs],[splitFlag,splitJobs]]){
    if(!fs.existsSync(enabled))continue
    try{worker(port,Infinity,queue,enabled)}
    catch(e){
      fs.writeFileSync(path.join(scratch,'guard-'+port+'.error'),String(e.stack))
      fs.rmSync(enabled,{force:true})
    }
  }
}
if(require.main===module){
  const [mode,p]=process.argv.slice(2)
  if(mode==='report')console.log(report().table)
  else {assert.equal(mode,'worker');assert(Number.isInteger(+p)&&+p>1024&&+p<65536);queued(+p)}
}
module.exports={build,arms,extra,clocks,jobs,follow,flag,scratch,dest,inspect,read,row,summarize,report,queued,
  schedule,gateArms,gateJobs,gateFlag,additional,rangeFlag,rangeJobs,trafficArms,trafficFlag,trafficJobs,
  combine,initRecovery,rallyArms,rallyFlag,rallyJobs,dispatchArms,dispatchFlag,dispatchJobs,scenarios,blindJobs,blindFlag,splitFlag,splitJobs}
