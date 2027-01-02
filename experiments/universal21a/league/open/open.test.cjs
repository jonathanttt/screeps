'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {directory,tree,revision}=require('./tooangel.cjs')
const {fault,pair,make}=require('./duel.cjs')
const pinned=require('./pair.json')
const calibration=require('./calibration.json')

test('both legs use the calibrated upstream source, terrain, CPU and seat-normalized challenger',()=>{
  const [a,b]=pinned
  assert.equal(a.leg,0)
  assert.equal(b.leg,1)
  assert.equal(a.source.tree,tree)
  assert.equal(a.source.revision,revision)
  assert.equal(a.cpu,300)
  assert.equal(a.limit,20000)
  assert.deepEqual(a.source,calibration.source)
  assert.deepEqual({...b,leg:0,entrant:a.entrant},a)
  assert.notEqual(a.entrant,b.entrant)
  assert.deepEqual(a.homes,['W4N2','W2N2'])
  assert.deepEqual(calibration.first,{spawn:1,harvest:28,upgrade:70,transfer:388})
  assert.equal(calibration.errors,0)
})
test('guest exceptions invalidate results even if the bot catches and logs the error',()=>{
  for(const msg of [{error:'oops'},{messages:{log:['error: bad room']}},{messages:{log:['Unhandled exception']}}])
    assert.ok(fault(msg))
  assert.equal(fault({messages:{log:['spawn ready']}}),false)
  assert.equal(fault({}),false)
})
test('reconstruct both scripts and validate accessible mineral locations when upstream is present',
  {skip:!fs.existsSync(directory)},()=>{
    assert.deepEqual(pair(20000),pinned)
    for(const p of pinned){
      const {match,guest}=make(p.leg)
      assert.equal(match.players[guest.seat].role,'guest')
      assert.equal(guest.seat,1-p.leg)
      for(const [j,[x,y]] of p.minerals.entries()){
        const terrain=match.world.terrain[j],k=x+y*50
        assert.equal(terrain[k],'1')
        assert([1,-1,50,-50].some(n=>terrain[k+n]==='0'))
        for(const xy of [...p.coords[j],p.controllers[j]])assert.notDeepEqual(xy,[x,y])
      }
    }
  })
