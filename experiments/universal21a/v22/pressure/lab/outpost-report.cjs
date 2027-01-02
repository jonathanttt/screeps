'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {compile}=require('./base.cjs')
const {modes,scenarios,file,limit,signature,strategy}=require('./outpost.cjs')
const {home,north}=require('./world.cjs')
const west='E52N17'
const zone=x=>x==null?null:x===north?'north':x===west?'west':x===home?'home':'other'
const sum=(a,fn)=>a.reduce((n,x)=>n+fn(x),0)
function run(mode,s,base){
  const d=JSON.parse(fs.readFileSync(file(mode,s)))
  assert.equal(d.limit,limit)
  assert.equal(d.engine,'4.4.3')
  assert.equal(d.mode,mode)
  assert.equal(d.scenario,s)
  assert.equal(d.version,base.manifest.version)
  assert.equal(d.code,signature(strategy(base.modules,mode)))
  assert.equal(d.frames.length,limit/50+1)
  const start=d.frames[0]
  const frames=d.frames.map((f,i)=>{
    assert.equal(f.tick,i*50||1)
    const orders=d.orders.filter(o=>o[0]<=f.tick)
    assert.equal(f.spawn,sum(orders,o=>o[3]))
    assert.equal(f.pilot,sum(orders,o=>o[4]?o[3]:0))
    assert.equal(f.afterSpawn,f.local+f.north+f.west-f.spawn)
    assert(f.stock>=0&&f.west>=0&&f.north>=0&&f.upgrades>=0)
    if(f.secondary)assert.notEqual(f.primary,f.secondary)
    return {...f,primary:zone(f.primary),secondary:zone(f.secondary),westBill:sum(orders,o=>o[2]===west&&['rm','rv','rc'].includes(o[1])?o[3]:0)}
  })
  const end=frames.at(-1)
  assert.equal(start.stock,2883)
  const {stop,...first}=d.first
  return {mode,frames,first,code:d.code,lowest:Math.min(...frames.map(f=>f.stock)),
    stopped:s==='contact'&&first.second<750?stop??null:null,
    westBalance:end.west-end.westBill,
    returned:s==='contact'&&first.second<750?frames.find(f=>f.tick>1100&&f.west>frames[22].west)?.tick??null:null,
    orders:d.orders.map(([t,role,room,price,trial])=>[t,role,zone(room),price,trial])}
}
function report(){
  const base=compile()
  const groups=scenarios.map(s=>{
    const rows=modes.map(v=>run(v,s,base))
    const ref=rows[0].frames.at(-1)
    for(const row of rows){
      const end=row.frames.at(-1)
      row.delta=Object.fromEntries(['local','west','north','spawn','upgrades','loss','stock','afterSpawn']
        .map(k=>[k,end[k]-ref[k]]))
      assert.equal(row.delta.afterSpawn,row.delta.local+row.delta.north+row.delta.west-row.delta.spawn)
    }
    return {scenario:s,rows}
  })
  return {version:base.manifest.version,engine:'4.4.3',limit,groups}
}
if(require.main===module){
  const data=report()
  require('../../../league/diagnostic/pool.cjs').saveOnce('outpost-results.json',data)
  for(const group of data.groups)console.log(group.scenario,group.rows.map(row=>row.mode+' '+row.delta.afterSpawn).join(' | '))
}
module.exports={report,run}
