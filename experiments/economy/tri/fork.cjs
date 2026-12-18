'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const [id,variant,from]=process.argv.slice(2)
assert(['stay','challenge'].includes(variant)&&/^[a-z0-9-]+$/.test(from)&&/^[a-z0-9-]+$/.test(id))
const root=path.join(__dirname,'runs',from)
const prior=JSON.parse(fs.readFileSync(path.join(root,'result.json')))
assert(prior.verified&&prior.end===50000&&prior.mode==='avoid')
const checkpoint=JSON.parse(fs.readFileSync(path.join(root,'boundary.json')))
assert.equal(checkpoint.result.end,50000)
let src=fs.readFileSync(path.join(__dirname,'bench.cjs'),'utf8').replaceAll('\r\n','\n')
function swap(a,b){
 assert.equal(src.split(a).length,2,'benchmark drift '+a)
 src=src.replace(a,()=>b)
}
async function patch({modules,digest,server,bots,initiative}){
 const changed={...modules[0]}
 let infra=changed.infra
 const replace=(a,b)=>{assert.equal(infra.split(a).length,2,a);infra=infra.replace(a,()=>b)}
 replace('const contest=invest','const renew=invest')
 replace('const battery=extensions.find',[
    'const challenge=(state.northCount||0)<4&&extensions.length>=7',
    'const contest=challenge||renew',
    'for(const agent of own)if(!agent.spawning&&agent.memory.role==="north")north(agent,P)',
    'const battery=extensions.find'
 ].join('\n  '))
 replace("if(contest&&!battery){ const o=order('v'",[
     'if(challenge&&!battery)return order("north",[CLAIM,MOVE])',
     "if(contest&&!battery){ const o=order('v'"
 ].join('\n  '))
 changed.infra=infra+'\n'+fs.readFileSync(path.join(__dirname,'challenge.js'),'utf8')
 const spawn='if(body && !sp.spawning && room.energyAvailable>=cost)sp.spawnCreep(body,name,{memory})'
 assert(changed.adaptive.includes(spawn))
 changed.adaptive=changed.adaptive.replace(spawn,spawn.replace(')sp.spawnCreep(body,name,{memory})','){\n    const ok=sp.spawnCreep(body,name,{memory});if(ok===OK&&memory.role==="north")Memory.infra.northCount=(Memory.infra.northCount||0)+1\n  }'))
 assert(changed.scout.includes('return bias(f)+'))
 changed.scout=changed.scout.replace('return bias(f)+','return bias(f)-((f>>1)===1&&v.reservation===me?120:0)+')
 initiative.hashes=Object.fromEntries(Object.entries(changed).map(([k,v])=>[k,digest(v)]))
 const code=server.common.storage.db['users.code']
 await code.update({user:bots[0].id},{$set:{modules:changed}})
 assert.deepEqual((await code.findOne({user:bots[0].id})).modules,changed)
}
swap('const stopped=tick>=50000&&players.every(p=>p.milestones.rcl5)','const stopped=false')
swap(" assert.equal(Number(await w.gameTime),through+1)",[
 ' assert.equal(through,50000)',
 ' const initiative=result.experiment={variant,from:through,attacks:0,energy:[0,0,0],reserved:[0,0,0],base:players.map(p=>({...p.stats,byRoom:p.stats.byRoom.slice()}))}',
 ' if(variant==="challenge")await patch({modules,digest,server,bots,initiative})',
 ' assert.equal(Number(await w.gameTime),through+1)'
].join('\n'))
swap("assert(![C.EVENT_ATTACK,C.EVENT_ATTACK_CONTROLLER].includes(event))",[
 'assert.notEqual(event,C.EVENT_ATTACK)',
 'if(event===C.EVENT_ATTACK_CONTROLLER){assert(variant==="challenge"&&j===1&&i===0);initiative.attacks++;initiative.firstAttack??=tick}',
 'if(event===C.EVENT_HARVEST&&j===1)initiative.energy[i]+=data.amount'
].join('\n'))
swap('let key=tick===1',[
 'if(holders[1]>=0)initiative.reserved[holders[1]]++',
 'if(holders[1]===0)initiative.firstWest??=tick',
 'if(holders[1]===-1)initiative.firstNeutral??=tick',
 'let key=tick===1'].join('\n'))
swap('if(key||stopped){','if(key||stopped||initiative.firstWest===tick||initiative.firstNeutral===tick||initiative.firstAttack===tick){')
swap('result.verified=true',[
 "initiative.delta=players.map(({stats:s},i)=>Object.fromEntries(['upgrades','spent','remoteHarvest','returned','harvested'].map(k=>[k,s[k]-initiative.base[i][k]])))",
 "console.log('Trial',JSON.stringify({...initiative,base:undefined,hashes:undefined}))",
 "result.verified=true"].join('\n'))
process.argv=[process.execPath,'bench.cjs',id,'53000','avoid','3',from]
Function('require','__dirname','variant','patch',src)(require,__dirname,variant,patch)
