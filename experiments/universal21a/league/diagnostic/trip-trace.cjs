'use strict'
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const energy=require('./home-trace.cjs')
// Private processor copy only. Keep command submission and fatigue distinct:
// a stationary truck need not have requested a step.
function create(home){
  return {
    attach(file,work,world,players,slot,horizon){
      energy.attach(file,work,world,players,slot,horizon)
      assert.equal(path.resolve(file),path.join(work,'queue.cjs'))
      assert(players.some(p=>world.rooms[p.room]===home))
      let src=fs.readFileSync(file,'utf8')
      function before(key,statement){
        assert.equal(src.split(key).length,2,key)
        src=src.replace(key,()=>statement+'\n'+key)
      }
      before('function processRoom(roomId,',`const tripTrace=require(${JSON.stringify(__filename)}).observer(${JSON.stringify(home)},${slot},${horizon},${JSON.stringify(path.join(work,'moves.json'))});`)
      before("driver.config.emit('processObject', object,", 'tripTrace.before(object,gameTime);')
      before("driver.config.emit('preProcessObjectIntents', object,", 'tripTrace.intent(object,objectIntents,gameTime);')
      before('meter.room(roomId,gameTime);','tripTrace.room(roomId,gameTime);')
      new Function('require',src)
      fs.writeFileSync(file,src)
    },
    read(work){
      const data=energy.read(work)
      data.find(s=>s.name===home).moves=JSON.parse(fs.readFileSync(path.join(work,'moves.json'),'utf8'))
      return data
    }
  }
}
function observer(home,slot,horizon,dest){
  const moves={},known=new Map()
  let ticks=0
  function index(o,t){
    const id=String(o._id)
    let a=known.get(id)
    if(!a){a=moves[id]=[];known.set(id,a)}
    if(a.at(-1)?.[0]!==t-slot)a.push([t-slot,0,0])
    return a.at(-1)
  }
  function truck(o){
    return o&&o.room===home&&o.type==='creep'&&!o.spawning&&o.body.some(b=>b.type==='carry')
  }
  return {
    before(o,t){if(truck(o)&&o.fatigue>0)index(o,t)[1]=o.fatigue},
    intent(o,c,t){if(c?.move&&truck(o))index(o,t)[2]=1},
    room(name,t){
      if(name!==home)return
      assert.equal(t,slot+(++ticks))
      if(ticks===horizon)fs.writeFileSync(dest,JSON.stringify(moves))
    }
  }
}
module.exports={create,observer}
