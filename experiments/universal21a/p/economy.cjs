'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const read=file=>fs.readFileSync(path.join(__dirname,'econ',file),'utf8').replaceAll('\r\n','\n')
function apply(modules){
 const m={...modules,nPrice:read('price.js'),pPackage:read('package.js')}
 for(const prefix of ['','he_']){
  const key=prefix+'u18remote',src=m[key]
  const part=(a,b)=>{
   const start=src.indexOf(a),end=src.indexOf(b,start+1)
   assert(start>=0&&end>start,a+' → '+b)
   return src.slice(start,end)
  }
  // Keep the phase-specific path, loading, and handoff routines. Replace
  // the single-room optimizer rather than running competing dispatchers.
  m[key]=[
   part("'use strict'",'function inspect(').replace('Keep one remote mining operation.', 'V21.P independently surveyed outposts.'),
   part('function closeEdges(','function assignExtra('),
   part('function work(','function demand('),
   part('function lines(','function ordersD('),
   part('function fleetPlan(','function run('),
   'const useBudget='+(!prefix),
   read('bundle.js'),read('run.js')
  ].join('\n')
 }
 // Succession bids must be checked against the correct origin room.
 const old='c.memory.line===line.id&&c.memory.target===target'
 assert(m.jControl.includes(old))
 m.jControl=m.jControl.replace(old,'c.memory.line===line.id')
 return m
}
module.exports={apply}
