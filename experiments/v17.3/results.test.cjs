'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {gunzipSync}=require('node:zlib')
const dir=path.join(__dirname,'../../v17/defense')
const replay=JSON.parse(gunzipSync(fs.readFileSync(path.join(dir,'raid.bin'))))
const rows=Object.fromEntries(replay.rows.map(r=>[r.result.id,r]))
const raid=require('./raid.json')
test('The archived room and replay agree on all 16 early deaths and the first loss',()=>{
 assert.equal(replay.real.length,219)
 assert.equal(replay.real.flatMap(f=>f.d).length,16)
 assert.equal(replay.real.findIndex(f=>f.d.length),9)
 for(let t=0;t<replay.ticks;t++){
   const zero=raid.trace[t].u.filter(u=>u[3]<=0).map(u=>u[0])
   assert.deepEqual(replay.real[t].d,zero)
 }
})
test('Every paired replay matches the CSV, hit points, death events, shots and charge timing',()=>{
 const [header,...lines]=fs.readFileSync(path.join(dir,'results.csv'),'utf8').trim().split(/\r?\n/)
 assert.equal(lines.length,24)
 assert.equal(Object.keys(rows).length,24)
 for(const line of lines){
   const {state,result:r}=rows[line.split(',')[0]]
   assert.equal(line,header.split(',').map(k=>r[k]??'').join(','))
   assert.equal(state.length,219)
   assert.deepEqual(state[0].u,replay.real[0].u)
   assert.equal(state.flatMap(f=>f.d).length,r.lost)
   assert.equal(state.flatMap(f=>f.a).filter(a=>a[4]==='t').length*10,r.spent)
   assert.equal(state.findIndex(f=>f.safe),r.activated==null?-1:r.activated+1)
   assert.equal(state.findIndex(f=>!f.u.some(u=>replay.roles[u[0]][0]==='raider')),r.neutral??-1)
   assert.equal(state.at(-1).e.reduce((s,v)=>s+v,0)+r.spent,r.energy*r.positions.length)
   for(const f of state)for(const [id,x,y,hp] of f.u)
     assert(x>=0&&x<50&&y>=0&&y<50&&hp>0&&hp<=replay.roles[id][1])
 }
})
test('Controls show time and energy boundaries on this single raid',()=>{
 assert.deepEqual(['none','single','pair','healer','late','bank60','bank70','cooldown'].map(id=>rows[id].result.lost),[16,1,0,1,1,15,0,16])
 assert.deepEqual(['entry','near','hit','bank60safe','bank70safe','hybrid'].map(id=>rows[id].result.activated),[0,1,2,1,null,null])
 assert.deepEqual([rows.pair.result.spent,rows.pair.result.neutral],[140,7])
})
test('Standalone V18 proposal handles relative cooldown, a moving scout and depleted towers without actions',()=>{
 const module={exports:{}}
 Function('module',require('./bundle.cjs')())(module)
 const {propose}=module.exports
 const tower={id:'t',pos:{x:10,y:9},my:true,hits:3000,hitsMax:3000,structureType:'tower',store:{energy:20}}
 const controller={my:true,level:5,pos:{x:8,y:10},safeModeAvailable:4,ticksToDowngrade:79000}
 const hostile={id:'r',pos:{x:10,y:10},my:false,hits:5000,body:[{type:'attack',hits:100}]}
 const room={tick:12500,structures:[tower],creeps:[],hostiles:[hostile],controller}
 const before=JSON.stringify(room),decision=propose(room)
 assert.equal(JSON.stringify(room),before)
 assert.equal(decision.activate,true)
 assert.deepEqual(decision.shots,[['t','r']])
 assert.deepEqual(decision.refill,[{id:'t',need:230}])
 assert.equal(propose({...room,protectedElsewhere:true}).activate,false)
 assert.equal(propose({...room,controller:{...controller,safeModeCooldown:3}}).activate,false)
 const scout=propose({...room,hostiles:[{...hostile,body:[{type:'move',hits:100}]}]})
 assert.equal(scout.activate,false);assert.deepEqual(scout.shots,[])
})

