'use strict'
// Read-only league telemetry. No API, sandbox or new simulation.
// node micro-audit.cjs [--live] [--sample | --tick=5000] engine/{results,scratch}/*.json.gz
// Pass explicit files in shells without glob expansion. --live may append
// complete spooled samples to a verified partial replay in memory only.
const assert=require('node:assert/strict')
const fs=require('node:fs'), path=require('node:path'), zlib=require('node:zlib')
const sha=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')

function load(file,live=false){
  const d=JSON.parse(zlib.gunzipSync(fs.readFileSync(file)))
  assert.equal(d.frames.at(-1).tick,d.recorded)
  if(live && !d.complete && file.endsWith('.partial.json.gz')){
    const spool=file.replace(/\.partial\.json\.gz$/,'.frames')
    let text
    try{text=fs.readFileSync(spool,'utf8')}catch(e){if(e.code==='ENOENT')return d;throw e}
    let frames
    try{frames=JSON.parse('['+text+']')}catch{return d} // a write in progress
    assert(frames.length>=d.frames.length && sha(frames.slice(0,d.frames.length))===sha(d.frames),
      'spool does not contain this checkpoint')
    d.frames=frames
  }
  return d
}

// One spawn and no accelerated structures in this scenario. Use completed
// extensions and the RCL limit, never a construction site or current bank.
function capacity(frame,i,room){
  const level=frame.scores[i].rcl
  const n=frame.structures.filter(o=>o[0]===room && o[3]==='extension' && o[4]===i).length
  assert(Number.isInteger(level)&&level>=1&&level<=8)
  return 300+Math.min(n,[0,0,5,10,20,30,40,50,60][level])*(level===8?200:level===7?100:50)
}
function paid(f,i){
  const parts=f.switchI.league[i].parts
  if (!parts) return null // legacy smoke may lack birth costs
  assert(Object.values(parts).reduce((a,b)=>a+b,0)===f.cost[i].spawn,'incomplete body account')
  const heal=parts.heal || 0
  assert(heal>=0 && heal%250===0)
  return heal
}
function duel(c){
  // hpLoss/removals are attributed once to the largest damage contributor,
  // with ties broken by seat. Neither field counts healer casts.
  const {first,strikes,damage,hpLoss,removed,deathEvents,lethal}=c
  return {first,strikes,damage,hpLoss,removed,deathEvents,lethal}
}
function audit(d,through){
  const {players,roles,limit}=d
  const frames=through==null ? d.frames : d.frames.filter(f=>f.tick<=through)
  if(through!=null) assert.equal(frames.at(-1)?.tick,through,"requested checkpoint not recorded")
  assert.deepEqual(roles.slice().sort(),[0,1,2])
  assert.deepEqual(roles.map(i=>players[i].version),d.league.versions)
  const f=frames.at(-1)
  assert(frames.every((v,k)=>v.tick===(k*50||1)) && f.tick<=limit)
  if(d.complete)assert.equal(d.frames.at(-1).tick,limit)
  // Use the same windows for all seats, including opponents with no HEAL.
  const a=roles[0],cap=t=>capacity(t,a,players[a].room)
  const cuts=[...new Set([frames.findIndex(t=>paid(t,a)>0),
    frames.findIndex(t=>cap(t)>=700),frames.findIndex(t=>cap(t)>=1000),
    frames.length-1].filter(i=>i>0))].sort((x,y)=>x-y)
  const rows=roles.map(i=>{
    const p=players[i], bank=f.ledger[i], side=f.account.sides[i]
    const milestones=[]
    let peak=0, firstHeal=null, prev=0
    for(const t of frames){
      const cap=capacity(t,i,p.room)
      if(cap>peak){
        peak=cap
        milestones.push({from:prev+1,to:t.tick,capacity:cap})
      }
      const heal=paid(t,i)
      if(firstHeal===null && heal>0){
        firstHeal={from:prev+1,to:t.tick}

      }
      prev=t.tick
    }
    const healCost=paid(f,i)
    const windows=[]
    for(const [n,k] of cuts.entries()){

      const end=frames[k], start=frames[n ? cuts[n-1] : 0]
      const net=t=>t.scores[i].harvest-t.scores[i].remoteHarvest+t.flow[i].delivered-
        t.cost[i].spawn-t.cost[i].build-t.cost[i].repair-t.cost[i].tower
      const military=t=>t.account.sides[i].raidCost+t.account.sides[i].escortCost
      const shots=t=>t.account.combat[i].reduce((s,v)=>s+v.strikes,0)
      windows.push({after:start.tick,through:end.tick,netRate:+((net(end)-net(start))/(end.tick-start.tick)).toFixed(3),
        delivered:end.flow[i].delivered-start.flow[i].delivered,
        attackDeaths:end.ledger[i].attackDeaths-start.ledger[i].attackDeaths,
        military:military(end)-military(start),strikes:shots(end)-shots(start),
        damage:end.ledger[i].damage-start.ledger[i].damage,
        spawn:end.cost[i].spawn-start.cost[i].spawn})
    }
    const against=roles.filter(j=>j!==i).map(j=>({enemy:players[j].version,
      inflicted:duel(f.account.combat[i][j]),received:duel(f.account.combat[j][i])}))
    return {version:p.version,peak, milestones, firstHeal,healCost,healParts:healCost===null?null:healCost/250,
      spawn:f.cost[i].spawn,military:side.raidCost+side.escortCost,
      raidBodies:side.raidCount,escortBodies:side.escortCount,
      attackDeaths:bank.attackDeaths,lostCost:bank.lostCost,lostCargo:bank.lostCargo,
      incomingDamage:bank.damage,delivered:f.flow[i].delivered,
      upgrades:f.scores[i].upgrades,
      score:f.scores[i].upgrades+bank.liquid+(bank.creepValue+bank.spawningValue+bank.builtValue)/2,
      against,windows}
  })
  return {seed:d.seed,leg:d.league.leg,tick:f.tick,complete:d.complete&&f.tick===limit,
    resolution:50,rows}
}

// A local checkpoint retains only a short tail of roomHistory. Associate it
// by terrain and all three home-bound program hashes. Its clock can differ
// from that of the compressed replay. Never report a missing trace as zero.
function tail(d,data){
  const db=name=>data.collections.find(c=>c.name===name).data
  if(sha(db('rooms.terrain').map(r=>r.terrain))!==sha(d.terrain))return null
  const programs=db('users.code').map(u=>[sha(u.modules),u.user])
  const users=d.players.map(p=>programs.find(([h])=>h===p.hash)?.[1])
  if(users.includes(undefined)||new Set(users).size!==3)return null
  const env=db('env')[0].data
  const history=d.rooms.map(room=>env['roomHistory:'+room])
  const through=env.gameTime-1
  if(!Number.isInteger(through)||through<1||through>d.limit)return null
  let from=through+1
  while(from>1 && history.every(h=>h?.[from-1])) from--
  if(from>through)return null
  const rows=d.players.map(p=>({version:p.version,healActions:0,simultaneousShots:0,
    healedWithPositiveHPDelta:0,positiveHPDelta:0,peakLiveHealers:0,woundedNoGunIdleTicks:0,mobilityLostTicks:0}))
  let prior=new Map()
  for(let tick=from;tick<=through;tick++){
    const live=new Map(), teams=[0,0,0]
    for(const rec of history)for(const [id,c] of Object.entries(JSON.parse(rec[tick]))){
      if(c.type!=='creep'||c.spawning||live.has(id))continue
      const i=users.indexOf(c.user)
      if(i<0)continue
      live.set(id,c.hits)
      const row=rows[i],log=c.actionLog||{}
      const livePart=part=>c.body.some(b=>b.type===part && b.hits>0)
      if(livePart('heal')){
        teams[i]++
        if(!livePart('move'))row.mobilityLostTicks++
        if(c.hits<c.hitsMax && c.body.some(b=>b.type==='ranged_attack') &&
            !livePart('ranged_attack') && !log.heal && !log.rangedHeal) row.woundedNoGunIdleTicks++
      }
      if(log.heal){
        row.healActions++
        if(log.rangedAttack)row.simultaneousShots++
      }
      // This lower bound misses damage cancelled on the same tick and
      // the first observation. Never treat nominal HEAL power as HP gained.
      if(log.healed && prior.has(id) && c.hits>prior.get(id)){
        row.healedWithPositiveHPDelta++
        row.positiveHPDelta+=c.hits-prior.get(id)
      }
    }
    rows.forEach((r,i)=>{r.peakLiveHealers=Math.max(teams[i],r.peakLiveHealers)})
    prior=live
  }
  return {from,through,rows:d.roles.map(i=>rows[i])}
}
function sample(d,dir){
  const matches=[]
  if(!fs.existsSync(dir)) return null
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    if(!entry.isDirectory() || !/^[012]-[a-z0-9]+$/i.test(entry.name))continue
    const file=path.join(dir,entry.name,'db.json')
    let db
    try {db=JSON.parse(fs.readFileSync(file,'utf8'))}
    catch(e){if(e.code==='ENOENT'||e instanceof SyntaxError)continue;throw e}
    const s=tail(d,db)
    if(s)matches.push(s)
  }
  return matches.length===1?matches[0]:null
}
module.exports={load,audit,tail,capacity,sample}
if(require.main===module){
  const args=process.argv.slice(2), files=args.filter(x=>!x.startsWith('--'))
  assert(files.length,'supply at least one league replay or partial')
  for(const file of files){
    const through=args.find(x=>x.startsWith('--tick='))
    const d=load(file,args.includes('--live')), result=audit(d,through?Number(through.split('=')[1]):null)
    if(!through && args.includes('--sample'))result.tail=sample(d,path.join(__dirname,'engine','scratch'))
    console.log(JSON.stringify(result))
  }
}
