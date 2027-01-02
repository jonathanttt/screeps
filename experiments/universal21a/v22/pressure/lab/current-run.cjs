'use strict'
// Local counterfactual only. Keep the archived C6 / C7 entry points intact.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const snap=require('./current-85258744.json')
const trial=process.argv[3]||'cold'
const extended=trial!=='cold'
const root=path.join(__dirname,'scratch','current-'+snap.tick+(extended?'-'+trial:''))
const code=p=>fs.readFileSync(require.resolve(p),'utf8').replaceAll('\r\n','\n')
function once(src,a,b){
  assert.equal(src.split(a).length,2,a)
  return src.replace(a,()=>b)
}
function world(){
  let src=once(code('./world.cjs'),"const fixture=require('./fixture.json')",'')
  src=once(src,'cpu:150','cpu:20')
  src=once(src,'const near=c.pos',"if(c.name==='sentinel')continue\n    const near=c.pos")
  src=once(src,"if(type==='creep'){",`if(type==='intruder')await addUnit(o,'sentinel',other.id)
    if(type==='spawn')await objects.update({room,type},{$set:{store:{energy}}})
    if(type==='creep'){`)
  if(extended)src=once(src,'  const key=env.keys.MEMORY',`  await w.addRoomObject(home,'mineral',38,22,{mineralType:'O',mineralAmount:49360,density:3})
    if(${trial==='finish'}){
      await objects.update({room:home,type:'storage'},{$set:{store:{energy:8000}}})
      await w.addRoomObject(home,'constructionSite',38,22,{user:bot.id,structureType:'extractor',progress:C.CONSTRUCTION_COST.extractor-100,progressTotal:C.CONSTRUCTION_COST.extractor})
    }
    if(${trial==='ready'}){
      await objects.update({room:home,type:'storage'},{$set:{store:{energy:8000}}})
      await w.addRoomObject(home,'extractor',38,22,{user:bot.id,hits:500,hitsMax:500,cooldown:0})
    }
    const key=env.keys.MEMORY`)
  const box={}
  new Function('require','module','fixture',src)(require,box,snap.rows)
  return box.exports
}
function runner(mode='c6'){
  let src=code('./outpost.cjs')
  src=src.slice(0,src.indexOf('if(require.main===module)'))
  if(extended)src=once(src,'const limit=1800','const limit='+(trial==='ready'?1800:trial==='finish'?2400:4800))
  for(const [a,b] of [
    ['if(e.event===C.EVENT_HARVEST&&i!==1)',"if(e.event===C.EVENT_HARVEST&&t?.type==='source'&&i!==1)"],
    ['assert(st.ok', 'assert(!st.industryError,st.industryError);assert(st.ok'],
    ['if(trial){\n        assert.equal(st.version',`if(st.v22){
        const ore=list.find(o=>o.type==='storage'&&mine(o)).store.O||0
        if(ore)first.oxygen??=tick
        if(st.v22.siteCode===0)first.site??=tick
        if(st.v22.order===0)first.drill??=tick
        if(tick%600===0)console.log(tick,st.v22.industry,st.v22.net,st.v22.home,st.v22.stock,ore)
      }
      if(trial){
        assert.equal(st.version`],
    ["require('./world.cjs')",'world'],
    ["root=path.join(__dirname,'scratch','outpost')",'root=folder'],
    ['port:39892','port:'+(({c6:39890,c7:39891,c8:39892,live22:39893})[mode]+(trial==='ready'?10:trial==='finish'?20:0))],
    ['const born=new Set',`const meter=require('../../meter.cjs').meter(pubsub,bot.id)
    const player=await db.users.findOne({_id:bot.id})
    assert.equal(player.cpu,20)
    const born=new Set`],
    ["if(scenario==='cold'&&!baseline)assert(totals.west>totals.pilot&&first.repaid)",''],
    ['assert(totals.upgrades>0&&totals.local>0&&totals.north>0)',`res.cpu=meter.report(limit,600)
      assert(res.cpu.complete)
      res.snapshot=snapshot.tick
      res.startStock=${['ready','finish'].includes(trial)?8000:0}||snapshot.rows.find(o=>o.type==='storage').energy
      res.cpuLimit=player.cpu`],
    ['frames.push({tick,',`const ctrl=list.find(o=>mine(o)&&o.type==='controller'&&o.room===home)
        const reserved=list.find(o=>o.type==='controller'&&o.room===north).reservation
        frames.push({tick,policy:st.v22,oxygen:list.find(o=>o.type==='storage'&&mine(o)).store.O||0,construction:list.find(o=>o.structureType==='extractor')?.progress,progress:ctrl.progress,holding:reserved?.user===bot.id,`],
    ['before=next;mem=m',`if(tick%600===0)console.log(mode,tick,totals.upgrades,totals.north,totals.west)
      before=next;mem=m`]
  ])src=once(src,a,b)
  return new Function('require','__dirname','world','folder','snapshot',src+'\nreturn run')(require,__dirname,world(),root,snap)
}
if(require.main===module){
  const mode=process.argv[2]
  assert(['cold','ore','ready','finish'].includes(trial))
  assert(['c6','c7','c8','live22'].includes(mode)&&process.execArgv.includes('--no-node-snapshot'))
  const os=require('node:os')
  os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)
  fs.mkdirSync(root,{recursive:true})
  const base=require('./base.cjs').compile()
  const old=mode==='c6'
  const release=old?{modules:base.modules,version:base.manifest.version}:require('./'+mode+'.cjs').release()
  if(fs.existsSync(path.join(root,release.version+'-cold.json')))process.exit(0)
  const lock=path.join(root,mode+'.lock')
  try{fs.writeFileSync(lock,String(process.pid),{flag:'wx'})}
  catch(e){if(e.code==='EEXIST')throw Error(mode+' already running, check '+lock);throw e}
  process.on('exit',()=>fs.unlinkSync(lock))
  runner(mode)(old?'C6':'Surplus','cold',release)
    .catch(e=>{console.error(e);process.exitCode=1})
}
module.exports={runner,root,world,snap}
