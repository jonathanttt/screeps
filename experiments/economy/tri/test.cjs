'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {prepare}=require('./world.cjs')
for(const policy of ['avoid','rush']){
 const {world:w,players,modules}=prepare(11989,policy)
 assert.deepEqual(players.map(p=>p.policy),['rush','rush',policy])
 for(const [i,p] of players.entries()){
   assert.equal(new Set(p.rooms).size,7)
   assert.deepEqual(p.targets,[1,3,4,5,6,7])
   assert.equal(p.fieldGates.length,15)
   for(const [k,v] of Object.entries(modules[i])){
     new Function(v)
     if(k!=='plan')assert.equal(v,modules[0][k])
   }
   for(let f=2;f<14;f++){
     let from=p.rooms[0]
     for(const [a,x,y,b,u,v] of p.fieldGates[f]){
       assert.equal(a,from)
       assert(p.rooms.includes(b))
       assert.equal(w.terrain[w.rooms.indexOf(a)][x+y*50],'0')
       assert.equal(w.terrain[w.rooms.indexOf(b)][u+v*50],'0')
       assert.equal(Math.abs(x-u)+Math.abs(y-v),49)
       from=b
     }
     assert.equal(from,p.rooms[f>>1])
   }
 }
}
console.log('3 seats, 36 remote routes, 2 policy assignments OK')
if(process.argv.length>2){
 const get=id=>JSON.parse(fs.readFileSync(path.join(__dirname,'runs',id,'result.json'),'utf8'))
 const trials=process.argv.slice(2).map(get)
 for(const x of trials){
   assert(x.verified&&x.trace)
   assert.deepEqual(x.moduleHashes,trials[0].moduleHashes)
   assert.equal(x.end,trials[0].end)
   assert.equal(x.trace,trials[0].trace)
   assert.deepEqual(x.players,trials[0].players)
   assert.deepEqual(x.contest,trials[0].contest)
 }
 console.log('Matching traces, measurements and modules:',trials[0].trace)
}
