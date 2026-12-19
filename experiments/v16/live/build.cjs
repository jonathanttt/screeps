'use strict'
// Build a candidate in an isolated local folder. No Steam or network calls.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const assert=require('node:assert/strict')
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex')
const upstreamCommit='0148e45c0bbb0c6fcaa62dd70810a1adb03f7452'
function original(file){
  const ref=upstreamCommit+':experiments/universal/src/'+file
  const {status,stdout}=require('node:child_process').spawnSync('git',['show',ref],{cwd:__dirname,encoding:'utf8',windowsHide:true})
  assert.equal(status,0,'V13 universal not found. Fetch feature/v13-universal or pass the path to its src directory.')
  return stdout.replaceAll('\r\n','\n')
}
const read=name=>fs.readFileSync(name,'utf8').replaceAll('\r\n','\n')
function compile(home,shard='shard3',source,baseline=false){
  assert(/^[WE]\d+[NS]\d+$/.test(home)&&/^shard\d+$/.test(shard))
  const names=['adaptive','colony','delivery','dock','infra','main','planner','remote','scale','transit']
  const modules=Object.fromEntries(names.map(n=>[n,source?read(path.join(source,n+'.js')):original(n+'.js')]))
  const upstream='13u-'+hash(JSON.stringify(modules)).slice(0,10)
  assert.equal(upstream,'13u-43f6b1f56d','V13 universal sources differ from the tested version')
  function patch(name,before,after) {
    assert.equal(modules[name].split(before).length,2,'Unexpected '+name+' hook')
    modules[name]=modules[name].replace(before,()=>after)
  }
  if(!baseline){
    modules.review16=read(path.resolve(__dirname,'review16.js'))
    const start="    require('adaptive').loop(spawn, plan, home)"
    patch('main',start,"    require('review16').sample(spawn, plan, home)\n"+start)
    const rebalance='if (candidates.length) m.field = candidates.sort(by(rank))[0].f.i'
    patch('adaptive',rebalance,`if (candidates.length) {
          const preferred = candidates.sort(by(rank))[0].f.i
          m.field = require('review16').redirect(sp, c, preferred, candidates, allocation, scale.targetCarry, trucks, piles)
        }`)
    patch('adaptive','fields, P, seatCount: seats.length','fields, P, seats, seatCount: seats.length')
    patch('scale','crew, sp, order, fields, P, seatCount','crew, sp, order, fields, P, seats, seatCount')
    const deficit='  if (fieldDeficit.length) {'
    patch('scale',deficit,deficit+`
    const next = require('review16').handover(sp, crew, fields, seats, upgraderBody(cap))
    if (next) return next`)
  }
  const version=baseline?upstream:'16review-'+hash(JSON.stringify(modules)).slice(0,10)
  modules.main=modules.main.replace('__HOME__',home).replace('__SHARD__',shard).replace('__VERSION__',version)
  for(const [name,code] of Object.entries(modules)){
    new vm.Script(code,{filename:name+'.js'})
    for (const [,key] of code.matchAll(/\brequire\(['"]([^'"]+)['"]\)/g))
      assert(Object.hasOwn(modules,key),'Missing module '+key)
  }
  return {modules,version,upstream}
}
function isolated(prefix) {
  const root=path.resolve(__dirname,'trials')
  fs.mkdirSync(root,{recursive:true})
  assert(!fs.lstatSync(root).isSymbolicLink())
  return fs.mkdtempSync(path.join(root,prefix+'-'))
}
if(require.main===module){
  const [home,shard,source]=process.argv.slice(2)
  const {modules,version}=compile(home,shard,source)
  const dir=isolated(version)
  for(const [k,v] of Object.entries(modules))fs.writeFileSync(path.join(dir,k+'.js'),v,{flag:'wx'})
  console.log(version,dir)
}
module.exports={compile,isolated}
