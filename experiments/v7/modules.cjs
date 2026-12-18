'use strict'
const fs=require('node:fs'),path=require('node:path')
function read(name){return fs.readFileSync(path.join(__dirname,name+'.js'),'utf8')}
module.exports=({plan})=>{
  const local=!plan.remoteSources&&!plan.reserve
  const modules={main:read(local?'../v6/main':plan.apprentice?'flex':'main'),plan:'module.exports='+JSON.stringify(plan),routing:read('../v6/routing')}
  if(!local)modules.remote=read(plan.pathMode?'pathing':plan.hybridBody?'hybrid':plan.interleave||plan.handoff?'direct':'remote')
  if(plan.reserve)modules.reserve=read('reserve')
  return modules
}
