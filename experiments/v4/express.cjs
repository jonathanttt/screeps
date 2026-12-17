'use strict'
process.chdir(__dirname)
const base=require('./sprint.json')
const specs=[
  [2,1,1,5,7],[2,1,2,5,5],[6,1,1,4,6],[6,1,2,5,5],
  [2,0,2,5,7],[2,0,1,5,5],[2,0,2,4,6,1],[6,0,2,5,5,1]
]
const rows=specs.map(([k,light,side,waitFar,waitNear,solo],i)=>{
  const origin=base[k-1]
  const plan={...origin.plan,shuttleBank:!solo,lightTruck:!!light,side,waitFar,waitNear,overflow:350}
  return {id:'e'+(i+1),parent:origin.id,finalist:true,sprint:true,express:true,plan}
})
require('fs').writeFileSync('express.json',JSON.stringify(rows,null,2)+'\n')
