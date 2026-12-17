'use strict'
process.chdir(__dirname)
const base=require('./finals.json')
const specs=[
  [1,1,1,4],[1,0,1,4],[2,1,1,4],[8,1,1,4],
  [1,1,0,5],[8,0,1,5],[1,1,1,6,1],[6,1,1,5]
]
const rows=specs.map(([k,m,c,waitFar,r],i)=>{
  const original=base[k-1]
  const plan={...original.plan,lightMiner:!!m,lightTruck:!!c,repeat:!!r,waitFar}
  return {id:'s'+(i+1),parent:original.id,finalist:true,sprint:true,plan}
})
require('fs').writeFileSync('sprint.json',JSON.stringify(rows,null,2)+'\n')
