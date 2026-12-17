'use strict'
const fs=require('node:fs'),path=require('node:path')
module.exports=({strategy,plan})=>{
  const source={s2:'../v4/sprint.js',rotation:'rotation.js',supply:'supply.js',combo:'combo.js',flow:'flow.js',tune:'tune.js'}[strategy]
  if(!source)throw Error('Unknown strategy')
  return {main:fs.readFileSync(path.join(__dirname,source),'utf8'),plan:'module.exports='+JSON.stringify(plan)}
}
