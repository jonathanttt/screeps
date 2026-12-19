'use strict'
// Lock selection before drawing unseen maps. No filtering on routes or outcomes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const crypto=require('node:crypto')
const plan=require('./plan.cjs')
const {moduleDigest}=require('../v13/pack.cjs')
const prior=require('../v14/blind-seeds.json')
const exclude=[...new Set([...require('../v8/seeds.json'),...require('../v9/seeds.json'),
  ...require('../v14/previous-seeds.json').seeds,...require('../v14/training-seeds.json').seeds,
  ...prior.excluded,...prior.seeds])].sort((a,b)=>a-b)
const target=path.join(__dirname,'blind-seeds.json')
const rankFile=path.join(__dirname,'policy','shortlist.json')
const load=f=>JSON.parse(fs.readFileSync(f))
const format={mode:'open',engine:'4.3.4',processor:'4.4.3',goal:5,limit:30000,successBefore:30000,
  stable:{seats:18,mapsBoth:9},exclude}
function fingerprint(){
  const h=crypto.createHash('sha256')
  for(const f of ['../v8/world.cjs','../v9/grid.cjs','../v10/plan.cjs','../v13/plan.cjs','../v14/plan.cjs',
    'bench.cjs','run.cjs','plan.cjs','policy/grid.cjs','policy/economy.js','policy/install.cjs','policy/rank.cjs','policy/shortlist.json']){
    h.update(f+'\0').update(fs.readFileSync(path.join(__dirname,f),'utf8').replaceAll('\r\n','\n')).update('\0')
  }
  // Also lock generated player code, including inherited roles and helpers.
  for(const seed of [906579,269994])for(const v of plan.variants)
    h.update(moduleDigest(plan.prepare(seed,'open',v).modules))
  return h.digest('hex')
}
function validate(spec,variants,hash){
  for(const [k,v] of Object.entries(format))assert.deepEqual(spec[k],v,k)
  assert.equal(variants.length,2)
  assert.equal(new Set(variants).size,2)
  assert(variants.every(v=>Object.hasOwn(plan.configs,v)))
  assert.deepEqual(spec.variants,variants)
  assert.equal(spec.seeds.length,10)
  assert.equal(new Set(spec.seeds).size,10)
  for(const s of spec.seeds)assert(Number.isInteger(s)&&s>=100000&&s<1000000&&!exclude.includes(s),'not an unseen seed')
  assert.equal(spec.sourceHash,hash,'Code changed after the draw')
  return spec
}
function check(){
  return validate(load(target),load(rankFile).winners,fingerprint())
}
function checkRace(seed,v){
  const spec=check()
  assert(spec.seeds.includes(seed)&&spec.variants.includes(v),'Unknown entry')
}
function draw(){
  assert(!fs.existsSync(target),'Preserve the existing draw')
  const ranked=load(rankFile)
  assert.deepEqual(ranked,require('./policy/rank.cjs').rank())
  const {winners:variants}=ranked,sourceHash=fingerprint()
  const seeds=new Set()
  while(seeds.size<10){
    const seed=crypto.randomInt(100000,1000000)
    if(!exclude.includes(seed))seeds.add(seed)
  }
  const spec={...format,variants,seeds:[...seeds],sourceHash,drawnAt:new Date().toISOString(),
    method:'Uniform crypto.randomInt without replacement. No map inspection or rejection after draw.'}
  validate(spec,variants,sourceHash)
  fs.writeFileSync(target,JSON.stringify(spec,null,2)+'\n',{flag:'wx'})
  return spec
}
if(require.main===module)console.log(process.argv.includes('--verify')?check():draw())
module.exports={check,checkRace,draw,validate,format,exclude,fingerprint}
