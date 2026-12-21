'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const map=require('../fixture-84965224.json')
const expansion=require('../src/expansion')
global.FIND_HOSTILE_STRUCTURES=1
global.FIND_HOSTILE_CREEPS=2
global.STRUCTURE_TOWER='tower'
global.ATTACK='attack'
global.RANGED_ATTACK='ranged_attack'
const seen=(reservation,owner)=>({controller:{reservation:reservation?{username:reservation}:undefined,owner:owner?{username:owner}:undefined},find:()=>[]})
test('real terrain bars the apparent E53N16 to E52N16 shortcut',()=>{
  const a=map.rooms.E53N16.terrain[0].terrain,b=map.rooms.E52N16.terrain[0].terrain
  let gaps=0
  for(let y=1;y<49;y++)if(!(Number(a[y*50])&1)&&!(Number(b[y*50+49])&1))gaps++
  assert.equal(gaps,0)
})
test('a reserved room can be crossed but owned transit blocks a four-room route',()=>{
  global.Game={map:{describeExits:n=>({
    E53N17:{7:'E52N17',5:'E53N16'},
    E52N17:{3:'E53N17',5:'E52N16'},
    E52N16:{1:'E52N17',5:'E52N15'},
    E52N15:{1:'E52N16'},
    E53N16:{1:'E53N17'},
  })[n]||{}}}
  const known={E52N17:seen('SunTzu'),E52N16:seen('SunTzu')}
  assert.deepEqual(expansion.route('E53N17','E52N15',known,'self').path,
    ['E53N17','E52N17','E52N16','E52N15'])
  known.E52N17=seen(null,'SunTzu')
  assert.equal(expansion.route('E53N17','E52N15',known,'self'),null)
  delete known.E52N17
  assert.equal(expansion.route('E53N17','E52N15',known,'self'),null)
})
