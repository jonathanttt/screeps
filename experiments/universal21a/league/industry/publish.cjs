'use strict'
const fs=require('node:fs'),path=require('node:path')
function publish(root){
  const dest=path.resolve(root,'v22/industry')
  fs.mkdirSync(dest,{recursive:true})
  const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8')
  const expose=name=>'(()=>{const module={};\n'+read(name)+'\nreturn module.exports})()'
  const data={survey:require('./survey-85248742.json'),upgrade:require('./upgrade-results.json'),
    five:require('./five-results.json'),medic:require('./medic-results.json'),route:require('./route-results.json'),cmd:read('market.js').replace(/\s*\r?\n\s*/g,' ').trim()}
  fs.writeFileSync(path.join(dest,'data.js'),'const snapshot='+JSON.stringify(data)+';\nconst {rank}='+expose('upgrade-budget.js')+';\nconst {plan}='+expose('planner.js')+';\n')
  for(const name of ['index.html','app.js'])fs.copyFileSync(path.join(__dirname,name),path.join(dest,name))
}
if(require.main===module)publish(process.argv[2])
module.exports={publish}
