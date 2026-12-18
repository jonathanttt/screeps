'use strict'
// Read and validate a completed match once. Cache just its compressed
// payloads and score series. Never touch a match the simulation is writing.
const path=require('node:path'), fs=require('node:fs'),assert=require('node:assert/strict')
const {policies,prepare}=require('./plan.cjs')
const {dir,validate,build}=require('./report.cjs')
const {render}=require('./page.cjs')
const {createHash}=require('node:crypto')
const hash=x=>createHash('sha256').update(x).digest('hex')
const cache=path.join(__dirname,'runs','ready')
fs.mkdirSync(cache,{recursive:true})
function part(seed,mode){
 const id=seed+'-'+mode,source=path.join(dir(id),id+'.json')
 if(!fs.existsSync(source))return
 const stat=fs.statSync(source)
 const out=path.join(cache,id+'.json')
 const planned=prepare(seed,mode)
 const tag=hash([stat.mtimeMs,stat.size,hash(fs.readFileSync(path.join(__dirname,'report.cjs'))),hash(JSON.stringify(planned.modules))].join('|'))
 if(fs.existsSync(out)){
   const saved=JSON.parse(fs.readFileSync(out,'utf8'))
   if(saved.tag===tag)return saved
 }
 const raw=fs.readFileSync(source)
 let run
 try{run=JSON.parse(raw)}catch(e){if(Date.now()-stat.mtimeMs<15000)return;throw e}
 assert.equal(run.id,id)
 validate(run,planned)
 const data=build([run]),thin=build([run],false,true)
 const growth=[]
 for(const f of run.frames)if(f.tick%500===0)f.scores.forEach((s,i)=>growth.push([seed,mode,run.players[i].name,f.tick,s.upgrades,s.returned,s.byRoom.W2N2||0,s.remoteHarvest-(s.byRoom.W2N2||0),s.spent,s.rcl,s.reserveTicks]))
 const record={id,tag,checksum:hash(raw),frames:run.frames.length,summary:data.runs[0],csv:data.csv,full:data.gzip[id],thin:thin.gzip[id],growth}
 fs.writeFileSync(out,JSON.stringify(record))
 console.log('Verified',id,run.end,record.frames,run.players.map(p=>p.milestones.rcl5))
 return record
}
function assemble(seed,parts,output){
 assert.equal(parts.length,policies.length)
 const csv=parts[0].csv.split('\n')[0]+'\n'+parts.map(p=>p.csv.slice(p.csv.indexOf('\n')+1)).join('')
 const trend=[['seed','mode','side','tick','upgrades','returned','central','edge','spent','rcl','reserveTicks'],...parts.flatMap(p=>p.growth)].map(row=>row.join(',')).join('\n')+'\n'
 const catalogue=parts.map(p=>[p.checksum,p.id+'.json'].join('  ')).join('\n')+'\n'
 for(const kind of ['thin','full']){
   const dest=kind==='thin'?path.join(__dirname,'runs','compact'):output
   const data={seed,runs:parts.map(p=>p.summary),gzip:Object.fromEntries(parts.map(p=>[p.id,p[kind]])),preview:false,horizon:50000,step:kind==='thin'?500:50,csv}
   fs.mkdirSync(dest,{recursive:true})
   const page=render(data)
   fs.writeFileSync(path.join(dest,'screeps-economy.html'),page)
   fs.writeFileSync(path.join(dest,'screeps-economy.csv'),csv)
   if(kind==='thin'){
     fs.writeFileSync(path.join(dest,'growth.csv'),trend)
     fs.writeFileSync(path.join(dest,'SHA256SUMS.txt'),catalogue)
   }
   console.log(kind,page.length)
 }
 console.log(csv)
}
async function main(){
 const seed=+(process.argv[2]||11989)
 const output=path.resolve(process.argv[3]||path.join(__dirname,'runs','report'))
 const done=new Map()
 while(done.size<policies.length){
   for(const mode of policies)if(!done.has(mode)){
     const value=part(seed,mode)
     if(value)done.set(mode,value)
   }
   if(done.size===policies.length)break
   if(!process.argv.includes('--wait'))return
   await new Promise(r=>setTimeout(r,10000))
 }
 assemble(seed,policies.map(m=>done.get(m)),output)
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1})
