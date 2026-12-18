'use strict'
// Reuse the economy instrumentation, changing only policy selection and scoring.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const eco=require('../economy/plan.cjs')
const variants=[...eco.policies,'v10','v10center','flow']
function parse(id){
  const m=/^([1-9]\d*)-([a-z0-9]+)-([a-z0-9]+)$/.exec(id)
  assert(m&&variants.includes(m[2])&&variants.includes(m[3]),'expected seed-west-east')
  return {seed:+m[1],mode:m[2]+'-'+m[3]}
}
function prepare(seed,mode){
  const [west,east]=mode.split('-')
  function load(key){
    if(eco.policies.includes(key))return eco.prepare(seed,key)
    assert(['flow','v10','v10center'].includes(key))
    return require('./plan.cjs').prepare(seed,key==='v10center'?'center':'open',key==='flow'?'flow':'both')
  }
  const a=load(west),b=load(east)
  assert.deepEqual(a.world,b.world)
  return {world:a.world,players:[a.players[0],b.players[1]],modules:[a.modules[0],b.modules[1]]}
}
function build(){
  let s=require('../economy/runner.cjs').build()
  function edit(a,b){
    assert.equal(s.split(a).length,2,'upstream drift: '+a)
    s=s.replace(a,()=>b)
  }
  s=s.replaceAll("require('../../plan.cjs')","require('../../duel.cjs')")
  edit("kind='eco-'","kind='duel-'")
  edit("for(const k of Object.keys(modules[0]))if(k!=='plan')assert.equal(modules[0][k],modules[1][k])",
    "const policies=mode.split('-');assert.equal(policies.length,2)")
  edit('assert.equal(modules[0].adaptive,modules[1].adaptive)',
    'if(policies[0]===policies[1])assert.equal(modules[0].adaptive,modules[1].adaptive)')
  edit('target:plans[i].target,targets:', 'policy:policies[i],target:plans[i].target,targets:')
  edit('if(plans[0].targets)for(const [n,bot]', 'if(plans.some(p=>p.targets))for(const [n,bot]')
  edit('if(p.targets.some(j=>holders[j]===i))',`if(holders[4]===i){mark(i,'central');s.centralTicks=(s.centralTicks||0)+1}
     if(p.targets.some(j=>holders[j]===i))`)
  edit('const stopped=tick>=50000 && players.every','const stopped=players.every')
  return s
}
function run(id,port,limit){
  parse(id)
  const dir=path.join(__dirname,'runs','duel-'+id+'-'+limit)
  fs.mkdirSync(dir,{recursive:true})
  const file=path.join(dir,'bench.cjs')
  fs.writeFileSync(file,build())
  const r=spawnSync(process.execPath,['--no-node-snapshot',file,id,String(limit),String(port)],{stdio:'inherit'})
  if(r.error)throw r.error
  assert.equal(r.status,0)
}
if(require.main===module){
  const [id,port='28111',limit='70000']=process.argv.slice(2)
  const {seed,mode}=parse(id),[a,b]=mode.split('-')
  run(id,+port,+limit)
  if(a!==b)run([seed,b,a].join('-'),+port+1,+limit)
}
module.exports={parse,prepare,build,variants}
