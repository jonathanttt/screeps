'use strict'
// Logs are sampled every 500 ticks. Only a final compressed replay counts as done.
const fs=require('node:fs'),path=require('node:path')
const {maps}=require('../p/protocol.json')
const variants=['O','P','V22'],ticks=70000
function read(seed,rotation,variant){
  const base=[variant,seed,rotation,ticks].join('-')
  const log=path.join(__dirname,'scratch',base+'.log')
  const out=path.join(__dirname,'results',base+'.json.gz')
  const complete=fs.existsSync(out),locked=fs.existsSync(out+'.lock')
  let row=null
  if(fs.existsSync(log)){
    for(const line of fs.readFileSync(log,'utf8').split(/\r?\n/).reverse()){
      if(!line.startsWith('{"rotation"')||!line.endsWith('}'))continue
      try{row=JSON.parse(line);break}catch{}
    }
  }
  return {seed,rotation,variant,tick:complete?ticks:row?.tick||0,tps:row?.tps||0,
    state:complete?'complete':locked?'locked':row?'interrupted':'pending',
    candidate:row?.stats?.find(entry=>entry[0]==='V21.A')||null}
}
function progress(){
  const rows=maps.flatMap(({seed,rotation})=>variants.map(v=>read(seed,rotation,v)))
  const completed=rows.filter(r=>r.state==='complete').length
  const total=rows.length*ticks,played=rows.reduce((n,row)=>n+row.tick,0)
  return {completed,scheduled:rows.length,played,total,percent:+(100*played/total).toFixed(2),rows}
}
if(require.main===module){
  const data=progress()
  if(process.argv.includes('--json'))console.log(JSON.stringify(data))
  else {
    const {rows,...totals}=data
    console.table(maps.map(({seed})=>Object.fromEntries([['seed',seed],...rows.filter(r=>r.seed===seed)
      .map(r=>[r.variant,r.state==='complete'?'done':r.state==='locked'?r.tick+' @ '+r.tps:r.state])])))
    console.log(totals)
  }
}
module.exports={progress}
