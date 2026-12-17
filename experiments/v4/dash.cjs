'use strict'
process.chdir(__dirname)
const base=require('./sprint.json')
const specs=[
  [2,31,30,5,7],[2,30,30,6,6],[2,30,31,5,6],[6,31,30,5,6],
  [2,31,31,5,6,1],[2,31,31,6,6,2],[2,31,30,5,6,1],[2,31,31,5,6,3]
]
const rows=specs.map(([k,y,z,waitFar,waitNear,t],i)=>{
  const origin=base[k-1]
  const plan={...origin.plan,docks:[[23,y],[27,z]],tiny:!!t,lightMiner:t===2,shuttle:!t,waitNear,waitFar,overflow:500}
  if(t===3)plan.order='m0 c0 m2 c2 m1 c1 m3 m4 m5 c3'.split(' ').concat(plan.order.slice(10))
  return {id:'d'+(i+1),parent:origin.id,finalist:true,sprint:true,dash:true,plan}
})
require('fs').writeFileSync('dash.json',JSON.stringify(rows,null,2)+'\n')
