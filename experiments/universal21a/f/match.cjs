'use strict'
const base=require('../e/match.cjs')
const hash=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex')
function match(seed,i,v){
 if(!['E','F','P','T','H','V','B'].includes(v))throw Error('unknown variant')
 const test='PTHV'.includes(v),power='HV'.includes(v)?3:1
 const r=base.match(seed,i,test?('TV'.includes(v)?'T':'P'):'E'),k=r.candidate
 if(v==='E')return r
 if(power===3){
   const j=r.players.findIndex(p=>p.version==='V18.C')
   const src=r.modules[j].main
   if(!src.includes('sp.spawnCreep([MOVE,ATTACK]')||!src.includes('energyAvailable>=130'))throw Error('patrol hook')
   r.modules[j].main=src.replace('energyAvailable>=130','energyAvailable>=390')
     .replace('sp.spawnCreep([MOVE,ATTACK]','sp.spawnCreep([MOVE,MOVE,MOVE,ATTACK,ATTACK,ATTACK]')
   r.players[j].hash=hash(r.modules[j])
 }
 r.power=power
 for(const name of ['home','risk','budget'])r.modules[k]=require('./'+name+'.cjs').install(r.modules[k])
 if(v==='B'){
   const hook='line.capacity<line.goal*.65'
   if(r.modules[k].fBudget.split(hook).length!==2)throw Error('buffer hook')
   r.modules[k].fBudget=r.modules[k].fBudget.replace(hook,'line.capacity<Math.min(5,line.work*2)*line.cycle')
 }
 r.players[k].hash=hash(r.modules[k])
 r.remoteHash=hash(base.locked.map(key=>r.modules[k][key]))
 return r
}
module.exports={...base,match}
