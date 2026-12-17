'use strict'
process.chdir(__dirname)
const base=require('./plans.json')
const rows=[5,2,1,3,4,0,5,5].map((index,i)=>{
  const parent=base.find(r=>r.id===(index?'top'+index:'control'))
  const plan={...parent.plan,docks:[[23,31],[27,31]],retireAt:2600}
  if(i===6)plan.refuel=false
  if(i===7)plan.docks=parent.plan.docks
  return {id:'f'+(i+1),parent:parent.id,finalist:true,plan}
})
require('fs').writeFileSync('finals.json',JSON.stringify(rows,null,2)+'\n')
