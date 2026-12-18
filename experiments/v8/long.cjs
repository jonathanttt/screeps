'use strict'
const assert=require('node:assert/strict')
// A separate, uninterrupted clean start. Keep every upgrade intent in the
// running sum, plus exact level-transition snapshots verified in roomObjects.
module.exports=async ({server,w,room,neighbor,bot,C,env,timer,ticks,id,hash,plan,getError})=>{
  assert(!plan.retireAt||plan.retireAt>ticks,'Long runs need a continuing roster')
  const targets=[0,0]
  for(let level=1;level<5;level++)targets.push(targets[level]+C.CONTROLLER_LEVELS[level])
  assert.deepEqual(targets,[0,0,200,45200,180200,585200])
  const samples=[],milestones={}
  let level=1,upgrades=0,lastActive=0
  for(let tick=1;tick<=ticks;tick++){
    await server.tick()
    timer.refresh()
    if(getError())throw Error(getError())
    const log=await env.hget(env.keys.ROOM_EVENT_LOG,room)
    for(const {event,data} of JSON.parse(log||'[]')){
      if(event===C.EVENT_UPGRADE_CONTROLLER){upgrades+=data.amount;lastActive=tick}
    }
    const close=upgrades>=targets[level+1]
    if(close||tick===1||!(tick%500)||tick===ticks){
      const [a,b]=await Promise.all([w.roomObjects(room),w.roomObjects(neighbor)])
      const ctrl=a.find(o=>o.type==='controller')
      assert.equal(upgrades,targets[ctrl.level]+ctrl.progress)
      const pop=objects=>objects.filter(o=>o.type==='creep'&&!o.spawning).length
      const changed=level!==ctrl.level
      if(changed){
        assert.equal(ctrl.level,level+1)
        level=ctrl.level
        milestones['rcl'+level]=tick
      }
      if(changed||tick===1||!(tick%500)||tick===ticks){
        const sample={tick,level,upgrades,progress:ctrl.progress,home:pop(a),east:pop(b)}
        samples.push(sample)
        console.log(id,tick,level,upgrades,sample.home,sample.east)
      }
      if(level===5)break
      if(tick-lastActive>=3000)break
    }
  }
  assert.equal(Number(await w.gameTime),samples.at(-1).tick+1)
  assert.equal(upgrades,(await bot.getData('gcl'))-1)
  return {id,seed:plan.seed,retireAt:plan.retireAt,hash,targets,samples,milestones,limit:ticks}
}
