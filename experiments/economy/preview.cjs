'use strict'
// Keep finished and partial results separate. This reader only uses V9
// checkpoints, never infers a completion time from an intermediate score.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {policies}=require('./plan.cjs')
const {dir,build}=require('./report.cjs')
const {render}=require('./page.cjs')
let previous=''
function example(seed,mode){
  const id=seed+'-'+mode,folder=dir(id)
  const get=f=>JSON.parse(fs.readFileSync(path.join(folder,f),'utf8'))
  const done=id+'.json'
  if(fs.existsSync(path.join(folder,done)))return get(done)
  const progress=get(id+'-progress.json')
  const cache=path.join(__dirname,'live',id)
  fs.mkdirSync(cache,{recursive:true})
  const tick=progress.frame.tick
  if(tick%500===0)fs.writeFileSync(path.join(cache,tick+'.json'),JSON.stringify(progress.frame))
  if(!fs.existsSync(path.join(folder,'preview',id+'.json')))return null
  const prefix=get('preview/'+id+'.json')
  const frames=prefix.frames.slice()
  for(const file of fs.readdirSync(cache).filter(s=>/^\d+\.json$/.test(s)).sort((a,b)=>parseInt(a)-parseInt(b))){
    if(parseInt(file)>frames.at(-1).tick&&parseInt(file)<=tick)frames.push(JSON.parse(fs.readFileSync(path.join(cache,file),'utf8')))
  }
  return {...prefix,id,players:progress.players,contest:progress.contest,frames,end:tick}
}
function preview(seed,filename){
  const all=policies.map(m=>example(seed,m))
  if(!all.every(Boolean))return
  const latest=all.map(r=>r.end)
  const tag=latest.join(' ')
  if(tag===previous)return
  const t=Math.floor(Math.min(...latest)/500)*500
  if(!all.every(r=>r.frames.some(f=>f.tick===t)&&(!(t>10000)||r.frames.some(f=>f.tick===t-10000)))){
    console.log('Waiting for common checkpoint',t);return
  }
  const data=build(all,true,true)
  const html=render(data)
  assert(html.includes('window.ECO='))
  const tmp=path.join(__dirname,'live','view.tmp')
  fs.writeFileSync(tmp,html)
  fs.copyFileSync(tmp,filename)
  previous=tag
  console.log('Preview T'+t,latest.join(' '))
  return all.every(r=>r.end>=50000&&(r.end===r.limit||r.players.every(p=>p.milestones.rcl5)))
}
if(require.main===module){
  const [seed='11989',file='preview.html',flag]=process.argv.slice(2)
  const step=()=>{
    try{
      if(preview(+seed,file))return
    }catch(err){if(!flag)throw err;console.error(err.message)}
    if(flag==='--watch')setTimeout(step,9000)
  }
  step()
}
