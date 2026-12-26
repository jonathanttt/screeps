'use strict'
// Instrument a private copy of the fixed V9 benchmark. Refuse to silently
// run against a changed source. Both seats use one policy, as in V9.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
function build(){
 let src=fs.readFileSync(path.join(__dirname,'../v9/bench.cjs'),'utf8').replaceAll('\r\n','\n')
 function patch(a,b){assert.equal(src.split(a).length,2,'V9 changed: '+a);src=src.replace(a,()=>b)}
 patch("require('./cases.cjs').parse(id),kind='v9-'+id","require('../../plan.cjs').parse(id),kind='eco-'+id")
 patch("require('./grid.cjs').prepare(seed,mode)","require('../../plan.cjs').prepare(seed,mode)")
 patch('...plans.map(p=>p.target)','...plans.flatMap(p=>p.targets||[p.target])')
 // Count consecutive missed heartbeat checks, not wall time spent suspended.
 patch("const timer=setTimeout(()=>fail(Error('No progress for 180 s')),180000)",
   "let lastBeat=0,beats=0,idle=0;const timer=setInterval(()=>{idle=lastBeat===beats?idle+1:0;lastBeat=beats;if(idle>=18)fail(Error('No progress in 18 heartbeat checks'))},10000)")
 patch('timer.refresh()', 'beats++')
 patch('target:plans[i].target,options:', 'target:plans[i].target,targets:plans[i].targets||[plans[i].target],options:')
 patch('if(holders[p.target]===i)','if(p.targets.some(j=>holders[j]===i))')
 patch("         assert.equal(j,players[i].target)","         assert(players[i].targets.includes(j));(s.byRoom??={})[rooms[j]]=((s.byRoom||{})[rooms[j]]||0)+data.amount")
 patch('if(data.amount>0&&players[0].target===players[1].target)','if(data.amount>0&&j===4)')
 patch('assert.equal(j,players[i].target);s.reserveEvents++','assert(players[i].targets.includes(j));s.reserveEvents++')
 patch('const stopped=players.every','const stopped=tick>=50000 && players.every')
 patch('if(key||stopped){', "if(key||stopped){\n     if(plans[0].targets)for(const [n,bot] of bots.entries()){\n        const memory=JSON.parse(await env.get(env.keys.MEMORY+bot.id));players[n].decision=memory.economy||null\n     }")
 patch('scores:players.map(p=>({...p.stats}))','scores:players.map(p=>({...p.stats,byRoom:{...p.stats.byRoom},decision:p.decision||null}))')
 patch('if(tick%500===0||tick===50||stopped){','if(tick%500===0||tick===50||stopped||tick===ticks){')
 patch("if(tick===500||tick===3000||tick===10000)","if(tick===500||tick===3000||tick===10000||tick===30000)")
 patch("fs.writeFileSync('results/'+id+'.json',JSON.stringify(result))","result.id=id;fs.writeFileSync('results/'+id+'.json',JSON.stringify(result))")
 return src
}
function run(id,port,limit=70000){
 require('./plan.cjs').parse(id)
 const dir=path.join(__dirname,'runs',id)
 fs.mkdirSync(dir,{recursive:true})
 const bench=path.join(dir,'bench.cjs')
 fs.writeFileSync(bench,build())
 const res=spawnSync(process.execPath,['--no-node-snapshot',bench,id,String(limit),String(port)],{stdio:'inherit'})
 if(res.error)throw res.error
 process.exitCode=res.status??1
}
if(require.main===module)run(...process.argv.slice(2))
module.exports={build}
