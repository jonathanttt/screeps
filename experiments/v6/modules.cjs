'use strict'
const fs=require('node:fs'),path=require('node:path')
module.exports=({strategy,plan})=>{
  const file={m2:'../v5/flow.js',invest:'invest.js',assist:'assist.js',main:'main.js'}[strategy]
  if(!file)throw Error('Unknown strategy')
  const main=fs.readFileSync(path.join(__dirname,file),'utf8')
  const modules={main,plan:'module.exports='+JSON.stringify(plan)}
  if(main.includes("require('routing')"))modules.routing=fs.readFileSync(path.join(__dirname,'routing.js'),'utf8')
  return modules
}
