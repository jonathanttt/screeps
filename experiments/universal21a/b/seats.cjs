'use strict'
const fs = require('node:fs'), assert = require('node:assert/strict')
const hash = modules => require('node:crypto').createHash('sha256').update(JSON.stringify(modules)).digest('hex')
const grid = require('../../v9/grid.cjs')
const v10 = require('../../v10/plan.cjs')
const original = require('../../economy/tri/world.cjs')
const corners = [0,8,2], spokes = [3,5,1]
const versions = ['V18.C','V21.A','V10']
// Use the V9 planner supplied to V10. Expose the third seat only at
// preparation time. V10 retains its original execution modules.
const src = fs.readFileSync(require.resolve('../../v9/grid.cjs'),'utf8')
const planner = src.slice(src.indexOf('const coord='), src.indexOf('function prepare('))
assert.equal(planner.split('const home=i?8:0,').length,2)
// Each mirrored corner room already has the correct inward gates. Move each
// entire room to a spoke, swap the displaced room into its old corner, and
// seal every border except the three home-to-center links (both faces).
function centralize(w) {
  const open={3:[1],5:[-1],1:[3],4:[-1,1,-3]}
  for(const [i,a] of corners.entries())for(const key of ['terrain','controllers','coords']){
    const b=spokes[i],v=w[key][a]
    w[key][a]=w[key][b]
    w[key][b]=v
  }
  w.terrain=w.terrain.map((row,j)=>[...row].map((cell,k)=>{
    const x=k%50,y=Math.floor(k/50)
    const side=x===0?-1:x===49?1:y===0?-3:y===49?3:0
    return side&&!open[j]?.includes(side)?'1':cell
  }).join(''))
  for(const [j,row] of w.terrain.entries())for(const [k,cell] of [...row].entries()){
    const x=k%50,y=Math.floor(k/50)
    const side=x===0?-1:x===49?1:y===0?-3:y===49?3:0
    if(!side||cell==='1')continue
    assert(open[j]?.includes(side))
    assert.equal(w.terrain[j+side][k-Math.sign(side)*(Math.abs(side)===1?49:2450)],'0')
  }
}
function prepare(seed,rotation,variant) {
  assert(Number.isSafeInteger(seed)&&seed>0)
  assert(['A','B','C','D','E','F'].includes(variant))
  assert([0,1,2].includes(rotation))
  const {world} = original.prepare(seed,'avoid')
  const homes=spokes
  centralize(world)
  // The center is now a direct neighbor, not a second hop via another room.
  const code=planner.replace('const home=i?8:0,','const home=homes[i],')
    .replace('candidates=adjacent(home).map(d=>home+d)','candidates=[4]')
    .replace('for(const room of [via,4])','for(const room of [via])')
    .replace('if(target===4)order.push(choice.via)','if(target!==choice.via)order.push(choice.via)')
  const makePlan = new Function('rooms','assert','homes',code+'\nreturn makePlan')(grid.rooms,assert,homes)
  const reference = v10.prepare(seed,'open','both')
  // Validate the full rotation up front, independently of who will use a plan.
  const plans=homes.map((room,i)=>{
    const plan=makePlan(world,i,'open')
    assert.deepEqual(plan.routeRooms,[world.rooms[room],world.rooms[4]])
    for(const f of [2,3])assert.equal(plan.fieldGates[f].length,1)
    for(const route of plan.routes)for(const [r,x,y] of route){
      assert([0,1].includes(r))
      assert(['0','2'].includes(world.terrain[r?4:room][50*y+x]))
    }
    return plan
  })
  const modules = []
  const players = homes.map((room,i)=>{
    const version = versions[(i+rotation)%3]
    let build, target
    if(version==='V10'){
      const plan=plans[i]
      modules.push({...reference.modules[0],plan:'module.exports='+JSON.stringify(plan)})
      build='both/open'
      target=plan.target
    } else {
      const compiler = version==='V21.A' ? require('../build.cjs') : require('../../universalc/build.cjs')
      const code=compiler.compile(world.rooms[room],'shard3')
      build=code.manifest.version
      assert.equal(build,version==='V21.A'?'21a-4e6bc64fcb':'18c-108723cc1a')
      if(version==='V21.A'&&variant!=='A'){
        // The only information available before first sight is static geometry.
        // Blind policies receive no generated plan and no seed.
        const intel=['B','D','F'].includes(variant)?{
          rooms:[{name:world.rooms[4],sources:world.coords[4],controller:world.controllers[4]}],
          plan:plans[i]
        }:null
        modules.push(require('./policy.cjs').install(code.modules,variant,intel))
      } else modules.push(code.modules)
    }
    return {version,variant:version==='V21.A'?variant:undefined,room,spawn:world.spawns[i],build,target,hash:hash(modules[i]),milestones:{},
      stats:{rcl:1,progress:0,upgrades:0,harvest:0,remoteHarvest:0,returned:0,alive:0,bank:300,
        mode:null,attacks:0,reserve:0,outside:0}}
  })
  return {world,players,modules}
}
module.exports={prepare}
