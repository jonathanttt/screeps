'use strict'
// Compare clean starts, including the original 10,000-tick replacement limit.
const fs=require('node:fs')
const {ids,verify}=require('./verify-long.cjs')
process.chdir(__dirname)
const load=suffix=>(suffix==='-rcl5'?[...ids,'f31']:ids).map(id=>JSON.parse(fs.readFileSync('results/'+id+suffix+'.json','utf8')))
const report={runs:load('-rcl5'),originals:load('-long')}
verify(report)
const output=['id,seed,stopReplacementAt,tick,rcl,upgrades,progress,home,east,sha256']
for(const row of [...report.runs,...report.originals]){
  console.log(row.id,row.id==='f31'?'':row.retireAt||10000,JSON.stringify(row.milestones),row.samples.at(-1).tick)
  for(const s of row.samples)output.push([row.id,row.seed,row.id==='f31'?'':row.retireAt||10000,s.tick,s.level,s.upgrades,s.progress,s.home,s.east,row.hash].join(','))
}
fs.writeFileSync('../../docs/v8-long.csv',output.join('\n')+'\n')
fs.writeFileSync('../../docs/v8-long.js','window.V8LONG='+JSON.stringify(report)+'\n')
