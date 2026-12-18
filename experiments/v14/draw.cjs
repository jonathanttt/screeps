'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const assert=require('node:assert/strict')
const training=require('./training-seeds.json')
const excluded=new Set([...require('../v9/seeds.json'),...require('./previous-seeds.json').seeds,...training.seeds])
const frozen=['plan.cjs','selection.cjs','run.cjs','blind-observer.cjs','starvation/starvation.js','starvation/starvation.cjs',
  'relay_fleet/backlog.js','relay_fleet/install.cjs','relay_fleet/relay.js','relay_fleet/fleet.js','remote_roi/remote-roi.cjs','remote_roi/roi.js']
function sourceHash(){
  const h=crypto.createHash('sha256')
  for(const f of frozen)h.update(f+'\0').update(fs.readFileSync(path.join(__dirname,f),'utf8').replaceAll('\r\n','\n')).update('\0')
  return h.digest('hex')
}
function check(spec) {
  const {seeds,variants,...rest}=training
  assert.equal(spec.variants.length,1)
  assert(require('./plan.cjs').variants.includes(spec.variants[0]))
  for(const k in rest)assert.deepEqual(spec[k],rest[k])
  assert.equal(spec.seeds.length,10)
  assert.equal(new Set(spec.seeds).size,10)
  for(const s of spec.seeds)assert(Number.isSafeInteger(s)&&s>=100000&&s<1000000&&!excluded.has(s))
  assert.equal(spec.sourceHash,sourceHash(),'V14 was modified after the draw')
}
function draw(){
  const out=path.join(__dirname,'blind-seeds.json')
  assert(!fs.existsSync(out),'Draw already exists')
  const {winner}=require('./selection.cjs').select()
  console.log('Locked variant',winner)
  const source=sourceHash(),seeds=new Set()
  while(seeds.size<10){
    const next=crypto.randomInt(100000,1000000)
    if(!excluded.has(next))seeds.add(next)
  }
  const spec={...training,variants:[winner],seeds:[...seeds],drawnAt:new Date().toISOString(),sourceHash:source,
    method:'node:crypto.randomInt without replacement, excluding V9 and V13 seeds',excluded:[...excluded]}
  check(spec)
  fs.writeFileSync(out,JSON.stringify(spec,null,2)+'\n',{flag:'wx'})
  return spec
}
if(require.main===module)console.log(draw())
module.exports={sourceHash,check,excluded}
