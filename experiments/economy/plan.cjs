'use strict'
const grid=require('../v9/grid.cjs')
const policies=['open','center','rush','avoid','split','dynamic']
function parse(id){
 const m=/^([1-9]\d*)-([a-z]+)$/.exec(id)
 if(!m||!policies.includes(m[2]))throw Error('Expected seed-'+policies.join('|'))
 return {seed:+m[1],mode:m[2]}
}
function prepare(seed,mode){
 if(mode==='center'||mode==='open')return grid.prepare(seed,mode)
 const race=grid.prepare(seed,'center')
 if(mode==='rush'){
   // Preserve early construction energy for extension capacity and keep
   // a replacement CLAIM on the way before earlier ones expire.
   for(const m of race.modules){
     m.infra=m.infra.replace('economy>=12','economy>=9')
       .replace('if(!contest&&economy>=8','if(extensions.length>=7&&!contest&&economy>=8')
       .replace('approach+70','approach+180')
       .replace('expiry<1200','expiry<1800')
     m.adaptive=m.adaptive.replace('roster.indexOf(next)>=10','roster.indexOf(next)>=8')
   }
   return race
 }
 return require('./routes.cjs').configure(race,mode)
}
module.exports={policies,prepare,parse}
