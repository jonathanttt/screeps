'use strict'
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process')
const here=x=>path.join(__dirname,x)
const variant=process.argv[2]||'continuity'
const parts={continuity:['continuity.js'],reroute:['continuity.js','reroute.js'],hedge:['continuity.js','reroute.js','hedge.js']}
const sources=['bench.cjs','allocate.js','pilot.js','south.js','../west/plan.cjs','../west/policy.js','../west/terrain.json','more.json']
const source=(f,extended)=>fs.readFileSync(here(f),'utf8').replaceAll('\r\n','\n')+
 (parts[extended]&&f==='pilot.js'?parts[extended].map(v=>fs.readFileSync(here(v),'utf8').replaceAll('\r\n','\n')).join(''):'')
function hash(extended){return require('node:crypto').createHash('sha256').update(sources.map(f=>source(f,extended)).join('\n')).digest('hex')}
function run(){
 if(!Object.hasOwn(parts,variant))throw Error('unknown variant')
 const stage=here('../scratch/'+variant+'/frontier')
 for(const f of sources){
  const target=path.join(stage,f)
  fs.mkdirSync(path.dirname(target),{recursive:true})
  fs.writeFileSync(target,source(f,variant))
 }
 if(fs.readFileSync(path.join(stage,'pilot.js'),'utf8')!==source('pilot.js',variant))throw Error('pilot mismatch')
 for(const scenario of ['renew','defend']){
  const target=here('data/front-'+scenario+'-'+variant+'.json')
  if(fs.existsSync(target))continue
  const job=spawnSync(process.execPath,['--no-node-snapshot','bench.cjs','reinvest',scenario,process.argv[3]||'40819'],{cwd:stage,windowsHide:true,stdio:'inherit'})
  if(job.status!==0)throw Error('engine run failed')
  const row=JSON.parse(fs.readFileSync(path.join(stage,'data/front-'+scenario+'-reinvest.json')))
  if(row.fingerprint!==hash(variant))throw Error('input mismatch')
  row.mode=variant
  fs.mkdirSync(here('data'),{recursive:true})
  fs.writeFileSync(target,JSON.stringify(row)+'\n')
 }
}
if(require.main===module)run()
module.exports={hash}
