'use strict'
// Observe the exact order in which the processor executes funding and spawn
// intents. Only instrument the fork's private queue. No changes to intents,
// sandbox code or room objects. Keep identities in the local raw trace.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const cash=require('./home-trace.cjs')
function observe(home){
  return {
    attach(lib,work,world,players,slot,horizon){
      cash.attach(lib,work,world,players,slot,horizon,true)
      let src=fs.readFileSync(lib,'utf8')
      function edit(a,b){
        assert.equal(src.split(a).length,2,a)
        src=src.replace(a,()=>b)
      }
      const q=JSON.stringify
      const out=path.join(work,'payments.jsonl')
      edit('function processRoom(roomId,',`const payments=require(${q(__filename)}).ledger(${q(home)},${q(out)})
function processRoom(roomId,`)
      const spawn="if (object.type == 'spawn') require('./processor/intents/spawns/intents')(object, objectIntents, scope);"
      edit(spawn,`if (object.type == 'spawn') {
          const intent=objectIntents.createCreep
          const debit=intent&&payments.start(object,intent,roomObjects)
          require('./processor/intents/spawns/intents')(object, objectIntents, scope);
          if(debit)payments.paid(gameTime,object,debit,roomObjects)
        }`)
      const creep="require('./processor/intents/creeps/intents')(object, objectIntents, scope);"
      edit(creep,`const funding=payments.track(object,objectIntents,roomObjects)
    ${creep}
    if(funding)payments.change(gameTime,object,funding)`)
      edit('meter.room(roomId,gameTime);','meter.room(roomId,gameTime);payments.flush(roomId,gameTime);')
      new Function('require',src)
      fs.writeFileSync(lib,src)
    },
    read(work){
      const rows=cash.read(work)
      const s=rows.find(x=>x.name===home)
      s.money=fs.readFileSync(path.join(work,'payments.jsonl'),'utf8').trim().split('\n').map(x=>JSON.parse(x))
      assert.equal(s.money.length,s.ticks)
      return rows
    }
  }
}
function ledger(home,out){
  let events=[]
  const energy=o=>o.store?.energy||0
  const pool=o=>o&&(o.type==='spawn'||o.type==='extension')
  const bank=(s,all)=>Object.values(all).reduce((n,o)=>n+(pool(o)&&!o.off&&o.user===s.user?energy(o):0),0)
  return {
    start(o,intent,all){
      if(o.room!==home)return
      return {name:intent.name,body:intent.body.slice(),busy:!!o.spawning,available:bank(o,all),
        limited:!!intent.energyStructures}
    },
    paid(t,o,x,all){
      events.push({t,kind:'spawn',...x,after:bank(o,all),accepted:o.spawning?.name===x.name})
    },
    track(o,i,all){
      if(o.room!==home)return
      const targets=new Set([all[i.withdraw?.id],all[i.transfer?.id]])
      const selected=Array.from(targets).filter(pool)
      if(selected.length)return selected.map(a=>[a,energy(a)])
    },
    change(t,o,rows){
      for(const [a,n] of rows){
        const gain=energy(a)-n
        if(gain)events.push({t,name:o.name,kind:gain>0?'deposit':'withdraw',amount:gain})
      }
    },
    flush(room,t){
      if(room===home){
        fs.appendFileSync(out,JSON.stringify({t,events})+'\n')
        events=[]
      }
    }
  }
}
module.exports={observe,ledger}
