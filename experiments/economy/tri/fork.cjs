'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const [id,variant,from,target='W2N3']=process.argv.slice(2)
assert(['W2N3','W2N2','both'].includes(target))
const both=target==='both',primary=both?'W2N2':target
assert(['stay','challenge'].includes(variant)&&/^[a-z0-9-]+$/.test(from)&&/^[a-z0-9-]+$/.test(id))
const root=path.join(__dirname,'runs',from)
const prior=JSON.parse(fs.readFileSync(path.join(root,'result.json')))
assert(prior.verified&&prior.end===50000&&prior.mode==='avoid')
const checkpoint=JSON.parse(fs.readFileSync(path.join(root,'boundary.json')))
assert.equal(checkpoint.result.end,50000)
const room=prior.rooms.indexOf(primary)
const west=require('./world.cjs').prepare(prior.seed,prior.mode).players[0]
const local=west.rooms.indexOf(primary)
assert(local>0&&west.order[local]===room)
const route=local*2
assert.equal(west.fieldGates[route].at(-1)[3],primary)
if(both)assert.equal(west.fieldGates[2].at(-1)[3],'W2N3')
const role=room===1?'north':'center'
console.log(target,'board index',room,'west index',local,'outbound gates',west.fieldGates[route])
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
 // Keep the historical north module identical. Change only the destination,
 // the paired gate chain and the label of the new agents in the center fork.
 const dispatch=fs.readFileSync(path.join(__dirname,'challenge.js'),'utf8')
   .replaceAll('P.controllers[1]','P.controllers['+local+']')
   .replaceAll('P.rooms[1]','P.rooms['+local+']')
   .replace('dest,1,2)','dest,1,'+route+')')
 changed.infra=(infra+'\n'+dispatch).replaceAll('north',role)
 const spawn='if(body && !sp.spawning && room.energyAvailable>=cost)sp.spawnCreep(body,name,{memory})'
 assert(changed.adaptive.includes(spawn))
 changed.adaptive=changed.adaptive.replace(spawn,spawn.replace(')sp.spawnCreep(body,name,{memory})','){\n    const ok=sp.spawnCreep(body,name,{memory});if(ok===OK&&memory.role==="north")Memory.infra.northCount=(Memory.infra.northCount||0)+1\n  }'))
 changed.adaptive=changed.adaptive.replaceAll('north',role)
 assert(changed.scout.includes('return bias(f)+'))
 changed.scout=changed.scout.replace('return bias(f)+','return bias(f)-((f>>1)==='+local+'&&v.reservation===me?120:0)+')
 if(both){
   // One spawn, alternating the target on successful births only. Every
   // agent still has just one CLAIM and one MOVE, with the normal lifetime.
   changed.infra=changed.infra
     .replace('(state.centerCount||0)<4','(state.centerCount||0)<8')
     .replace('return order("center",[CLAIM,MOVE])','return order(state.centerCount%2?"north":"center",[CLAIM,MOVE])')
     .replace('center(agent,P)','center(agent,P)\n  for(const agent of own)if(!agent.spawning&&agent.memory.role==="north")north(agent,P)')
     +'\n'+fs.readFileSync(path.join(__dirname,'challenge.js'),'utf8')
   changed.adaptive=changed.adaptive.replace('memory.role==="center"','(memory.role==="center"||memory.role==="north")')
   changed.scout=changed.scout.replace('(f>>1)===3&&v.reservation','((f>>1)===3||(f>>1)===1)&&v.reservation')
   assert(changed.infra.includes('function north(')&&changed.infra.includes('function center('))
   assert(changed.infra.includes('state.centerCount%2?'))
 }
 initiative.hashes=Object.fromEntries(Object.entries(changed).map(([k,v])=>[k,digest(v)]))
 const code=server.common.storage.db['users.code']
 await code.update({user:bots[0].id},{$set:{modules:changed}})
 assert.deepEqual((await code.findOne({user:bots[0].id})).modules,changed)
}
swap('const stopped=tick>=50000&&players.every(p=>p.milestones.rcl5)','const stopped=false')
swap(" assert.equal(Number(await w.gameTime),through+1)",[
 ' assert.equal(through,50000)',
 ' const initiative=result.experiment={variant,target,room,local,route,from:through,attacks:0,history:[],agents:[],firstHarvest:null,energy:[0,0,0],reserved:[0,0,0],base:players.map(p=>({...p.stats,byRoom:p.stats.byRoom.slice()}))}',
 ' if(both){initiative.extra={room:1,history:[],energy:[0,0,0],reserved:[0,0,0],attacks:0};initiative.overlap=0}',
 ' if(variant==="challenge")await patch({modules,digest,server,bots,initiative})',
 ' assert.equal(Number(await w.gameTime),through+1)'
].join('\n'))
swap("assert(![C.EVENT_ATTACK,C.EVENT_ATTACK_CONTROLLER].includes(event))",[
 'assert.notEqual(event,C.EVENT_ATTACK)',
 'const trial=j===room?initiative:both&&j===1?initiative.extra:null',
 'if(event===C.EVENT_ATTACK_CONTROLLER){assert(variant==="challenge"&&trial&&i===0);trial.attacks++;trial.firstAttack??=tick}',
 'if(event===C.EVENT_HARVEST&&trial){trial.energy[i]+=data.amount;if(i===0&&data.amount>0)trial.firstHarvest??=tick}'
].join('\n'))
swap('let key=tick===1',[
 'for(const m of [initiative,initiative.extra].filter(Boolean)){',
 ' const h=holders[m.room]',
 ' if(m.history.at(-1)?.holder!==h)m.history.push({tick,holder:h})',
 ' if(h>=0)m.reserved[h]++',
 ' if(h===0)m.firstWest??=tick',
 ' if(h===-1)m.firstNeutral??=tick',
 '}',
 'if(both&&holders[1]===0&&holders[4]===0){initiative.firstBoth??=tick;initiative.overlap++}',
 'let key=tick===1'].join('\n'))
swap('s.spent+=cost','s.spent+=cost; if(i===0&&(c.name.startsWith(role+"-")||both&&c.name.startsWith("north-")))initiative.agents.push([tick,c.name,cost])')
swap('if(key||stopped){','if(key||stopped||initiative.extra?.firstWest===tick||initiative.firstBoth===tick||initiative.firstHarvest===tick||initiative.history.at(-1).tick===tick||initiative.firstWest===tick||initiative.firstNeutral===tick||initiative.firstAttack===tick){')
swap('result.verified=true',[
 "initiative.delta=players.map(({stats:s},i)=>Object.fromEntries(['upgrades','spent','remoteHarvest','returned','harvested'].map(k=>[k,s[k]-initiative.base[i][k]])))",
 "console.log('Trial',JSON.stringify({...initiative,base:undefined,hashes:undefined,history:undefined,extra:initiative.extra?{...initiative.extra,history:undefined}:null}))",
 "result.verified=true"].join('\n'))
process.argv=[process.execPath,'bench.cjs',id,'53000','avoid','3',from]
Function('require','__dirname','variant','patch','target','room','local','route','role','both',src)(require,__dirname,variant,patch,target,room,local,route,role,both)
