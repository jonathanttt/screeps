'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os')
const {spawn}=require('node:child_process')
const {first,breed,select}=require('./genes.cjs')
const {plan}=require('./race.cjs')
const draw=require('./draw.json')
const {read,income}=require('../engine/score.cjs')
const {measures}=require('../../v22/publish.cjs')
const delay=n=>new Promise(r=>setTimeout(r,n))
function game(d,j){
  require('../four/publish.cjs').validate(j,d,true)
  assert.equal(d.fixedCodeCache,true)
  const f=d.frames.at(-1),old=d.frames.at(-51)
  const sides=j.roles.map((seat,k)=>{
    const p=d.players[seat]
    const {score,upgrades,delivered,military,losses}=measures(d.frames,d.frames.length-1,seat)
    const denied=f.account.combat[seat].reduce((s,x,i)=>s+(i===seat?0:x.lostCost),0)
    return {version:j.versions[k],seat,score,upgrades,delivered,military,losses,denied,
      tail:(income(f,seat)-income(old,seat))/2500,rcl3:p.milestones.rcl3??null,rcl4:p.milestones.rcl4??null}
  })
  return {seed:j.seed,rotation:j.rotation,sides}
}
async function run(gen,j,port){
  const dest=path.join(__dirname,'results',j.id+'.json.gz')
  if(!fs.existsSync(dest)){
    while(os.freemem()<1.35*1024**3)await delay(15000)
    if(process.argv.includes('--share')&&fs.existsSync(path.join(__dirname,'../verdict.json')))throw Error('release worker slot to four-player league')
    assert(!fs.existsSync(dest+'.lock'))
    const fd=fs.openSync(path.join(__dirname,'scratch',j.id+'.log'),'a')
    const p=spawn(process.execPath,['--no-node-snapshot','race.cjs',gen,j.rotation,port],{
      cwd:__dirname,windowsHide:true,stdio:['ignore',fd,fd]})
    fs.closeSync(fd)
    console.log('start',new Date().toISOString(),j.id,p.pid)
    const code=await new Promise((resolve,reject)=>{p.on('exit',resolve);p.on('error',reject)})
    assert.equal(code,0)
  }
  return game(read(dest),j)
}
async function main(){
  os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
  for(const name of ['results','scratch'])fs.mkdirSync(path.join(__dirname,name),{recursive:true})
  let candidates=first
  for(let gen=0;gen<3;gen++){
    const jobs=plan(gen,candidates),data={candidates,jobs}
    const lock=path.join(__dirname,'generation'+gen+'.json')
    if(fs.existsSync(lock))assert.deepEqual(data,JSON.parse(fs.readFileSync(lock)))
    else fs.writeFileSync(lock,JSON.stringify(data,null,2)+'\n',{flag:'wx'})
    const games=[]
    for(const j of jobs)games.push(await run(gen,j,39631))
    const table=select(games)
    const next=breed(gen+1,candidates,table,draw.mutation+gen)
    const report={gen,table,games,next}
    fs.writeFileSync(path.join(__dirname,'scores'+gen+'.json'),JSON.stringify(report,null,2)+'\n')
    console.table(table)
    candidates=next
  }
}
if(require.main===module)main().catch(err=>{console.error(err);process.exitCode=1})
module.exports={game}
