'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {quote}=require('./clock-policy.js')
const base={cap:700,workCap:15,net:18,path:54,role:'rc',workers:[{work:5,ttl:700}],
  cost:500,bodySize:10,source:{work:3,trucks:3}}
test('quote uses delivery time, actual spawn occupation and projected expiry',()=>{
  assert.deepEqual(quote(base),{price:700,parts:5,next:5,floor:15,lead:192})
  const withWorker=extra=>quote({...base,workers:[...base.workers,{work:10,...extra}]})
  assert(withWorker({ttl:192}))
  assert(!withWorker({ttl:193}))
  assert(!withWorker({spawning:true}))
  assert(quote({...base,workers:[{work:10,ttl:300}]}))
  assert.equal(quote({...base,net:10}).lead,212)
  assert.equal(quote({...base,cap:450,workers:[]}).price,450)
  assert.equal(quote({...base,cap:650}).price,650)
})
test('low net and indispensable remote orders keep their turn',()=>{
  for(const patch of [{net:7},{workCap:5},{role:'scout'},{advance:true},
    {role:'rm',source:{work:0}},{source:{trucks:0}},{cap:300},{path:NaN},{cost:0},{bodySize:NaN}]){
    assert.equal(quote({...base,...patch}),undefined)
  }
  assert(quote({...base,role:'rv'}))
})
test('ship the exact saved agents unless changing the remote queue is requested',()=>{
  const {r,job}=require('./pursuit.cjs').build(7,'Charter'),old=r.modules[job.seat]
  const {build}=require('./clock-build.cjs')
  assert.equal(build(old,'Base'),old)
  for(const name of ['Window','DryWindow']){
    const m=build(old,name),base=build(old,name==='Window'?'Base':'Dry')
    assert.deepEqual(Object.keys(m).filter(k=>m[k]!==base[k]).sort(),['he_u18remote','turn'])
    assert(!old.turn)
  }
})
test('withdrawal stays unless the current accepted purchase would be unfunded',()=>{
  const escrow=require('./escrow-policy.js')
  const called=[],c={room:{name:'H'},cancelOrder:k=>{called.push(k);return 0}}
  function tryBill(t,n,bank=450){
    return escrow({room:{name:'H',energyAvailable:bank}},['unit'],42,
      {paid:t,take:{amount:50,name:'b'}},{b:c},{unit:n},0)
  }
  assert.equal(tryBill(41,450),undefined)
  assert.equal(tryBill(42,400),undefined)
  assert.equal(tryBill(42,450,449),undefined)
  assert.equal(called.length,0)
  assert.deepEqual(tryBill(42,450),{bill:450,energy:450,amount:50})
  assert.deepEqual(called,['withdraw','move'])
})
test('escrow does not leak into reference or deadline-only scripts',()=>{
  const {r,job}=require('./pursuit.cjs').build(4,'Charter'),m=r.modules[job.seat]
  const {build}=require('./clock-build.cjs')
  for(const name of ['Sink','Base','DryWindow']){
    const old=build(m,name),n=build(m,name==='Base'?'Escrow':name+'Escrow')
    assert(!old.escrow)
    assert.deepEqual(Object.keys(n).filter(k=>n[k]!==old[k]).sort(),['colony','escrow','he_colony','he_infra','infra'])
  }
})
function temp(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clock-trace-'))
  t.after(()=>{
    for(const f of fs.readdirSync(dir))fs.unlinkSync(path.join(dir,f))
    fs.rmdirSync(dir)
  })
  return dir
}
test('observer compiles against the installed processor without changing its source',t=>{
  const tmp=temp(t),lib=path.join(tmp,'queue.cjs')
  const source=path.join(path.dirname(require.resolve('@screeps/engine/package.json')),'dist','processor.js')
  fs.writeFileSync(lib,fs.readFileSync(source,'utf8').replace(/^#!.*$/m,''))
  require('./clock-trace.cjs').observe('a').attach(lib,tmp,{rooms:['a'],coords:[[]],controllers:[[1,1]]},[{room:0}],100,10)
  const str=fs.readFileSync(lib,'utf8')
  assert(str.includes('payments.paid')&&str.includes('meter.pick'))
  assert(!fs.readFileSync(source,'utf8').includes('payments.paid'))
})
test('record failed and accepted bids at settlement, including preceding withdrawals',t=>{
  const dir=temp(t),out=path.join(dir,'payments.jsonl'),p=require('./clock-trace.cjs').ledger('a',out)
  const s={type:'spawn',room:'a',user:'me',store:{energy:300}},e={type:'extension',user:'me',store:{energy:50}}
  const c={name:'builder',room:'a'},all={s,e,other:{...e,user:'them'},off:{...e,off:true}}
  const x=p.track(c,{withdraw:{id:'s'}},all)
  s.store.energy=250
  p.change(2,c,x)
  const intent={body:['work','work','work','move'],name:'u'}
  const fail=p.start(s,intent,all)
  assert.equal(fail.available,300)
  p.paid(2,s,fail,all)
  p.flush('a',2)
  s.store.energy=300
  const good=p.start(s,intent,all)
  s.store.energy=0;e.store.energy=0;s.spawning={name:'u'}
  p.paid(3,s,good,all)
  p.flush('a',3)
  const [a,b]=fs.readFileSync(out,'utf8').trim().split('\n').map(v=>JSON.parse(v))
  assert.equal(a.events[0].amount,-50)
  assert.equal(a.events[1].accepted,false)
  assert.equal(b.events[0].available,350)
  assert.equal(b.events[0].accepted,true)
  assert.equal(b.events[0].after,0)
})
