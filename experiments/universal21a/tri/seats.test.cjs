'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {prepare}=require('./seats.cjs')
test('the pressure map preserves each home interior and the center; all three routes are direct',()=>{
  const old=prepare(0)
  const inside=s=>s.match(/.{50}/g).slice(1,49).map(r=>r.slice(1,49)).join('')
  const adjacent=(terrain,j)=>{
    const r=terrain[j],dest=[]
    if(r.slice(0,50).includes('0'))dest.push(j-3)
    if(r.slice(2450).includes('0'))dest.push(j+3)
    if(r.match(/.{50}/g).some(row=>row[0]==='0'))dest.push(j-1)
    if(r.match(/.{50}/g).some(row=>row[49]==='0'))dest.push(j+1)
    return dest.sort()
  }
  for(let rotation=0;rotation<3;rotation++){
    const original=rotation?prepare(rotation):old
    const {world,players,modules}=prepare(rotation,true)
    assert.deepEqual(adjacent(world.terrain,4),[1,3,5])
    for(let j=0;j<9;j++)if(j!==4)assert.deepEqual(adjacent(world.terrain,j),[1,3,5].includes(j)?[4]:[])
    for(const k of ['coords','controllers'])assert.deepEqual(old.world[k][4],world[k][4])
    assert.equal(inside(old.world.terrain[4]),inside(world.terrain[4]))
    for(const [i,p] of players.entries()){
      const from=original.players[i]
      assert.equal(from.version,p.version)
      assert.deepEqual(from.spawn,p.spawn)
      assert.equal(inside(old.world.terrain[from.room]),inside(world.terrain[p.room]))
      for(const k of ['coords','controllers'])assert.deepEqual(old.world[k][from.room],world[k][p.room])
      for(const [key,src] of Object.entries(modules[i])){
        if(key==='main'&&p.version!=='V10')assert.equal(src,original.modules[i].main.replace(old.world.rooms[from.room],world.rooms[p.room]))
        else if(key==='plan'&&p.version==='V10'){
          const info=JSON.parse(src.slice('module.exports='.length))
          assert.deepEqual(info.routeRooms,[world.rooms[p.room],world.rooms[4]])
          for(const f of [2,3])assert.equal(info.fieldGates[f].length,1)
        }else assert.equal(src,original.modules[i][key])
      }
    }
  }
})
