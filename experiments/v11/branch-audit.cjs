'use strict'
// Offline Git blob audit. Compare identical repository paths, never basenames.
// node branch-audit.cjs trees.json [path ...]   ("-" reads JSON from stdin)
// Input: {branchName:{gitPath:blobSha}}. Accept paths relative to experiments/.
// 0 no observed divergence (check missing), 1 conflicting blobs, 2 bad input.
const fs=require('node:fs')
const required=['v9/bench.cjs','v9/grid.cjs','rival/pack.cjs','economy/run.cjs']
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
function normalize(p){
  if(typeof p!=='string'||!p)throw Error('Expected a nonempty Git path')
  return p.replace(/^\.\//,'').replace(/^experiments\//,'')
}
function audit(input,paths=[]){
  if(!record(input)||Object.keys(input).length<2)throw Error('Supply at least two branch trees')
  const branches=Object.keys(input).sort()
  const byPath=new Map()
  for(const branch of branches){
    const tree=input[branch]
    if(!branch||!record(tree))throw Error('Invalid tree: '+branch)
    for(const [raw,value] of Object.entries(tree)){
      const p=normalize(raw)
      if(typeof value!=='string'||!/^[0-9a-f]{7,64}$/i.test(value))
        throw Error('Invalid blob SHA for '+branch+' / '+raw)
      if(!byPath.has(p))byPath.set(p,new Map())
      const files=byPath.get(p),sha=value.toLowerCase()
      if(files.has(branch)&&files.get(branch)!==sha)throw Error('Ambiguous path: '+p)
      files.set(branch,sha)
    }
  }
  const selected=new Set(paths.length?paths.map(normalize):required)
  if(!paths.length)for(const [p,m] of byPath){
    if(m.size>=2 && /\.[cm]?js$/.test(p) && !/(^|\/)(node_modules|runs|results|server)\//.test(p))selected.add(p)
  }
  const versions=Object.create(null),divergent=Object.create(null),missing=Object.create(null)
  let complete=0,partial=0,singleton=0,absent=0
  for(const p of [...selected].sort()){
    const files=byPath.get(p)||new Map()
    const gaps=branches.filter(b=>!files.has(b))
    if(gaps.length)missing[p]=gaps
    const groups=new Map()
    for(const [branch,sha] of files){
      if(!groups.has(sha))groups.set(sha,[])
      groups.get(sha).push(branch)
    }
    if(groups.size>1)divergent[p]=Object.fromEntries(groups)
    else if(groups.size===1){
      versions[p]=groups.keys().next().value
      if(files.size===1)singleton++
      else if(gaps.length)partial++
      else complete++
    }else absent++
  }
  const summary={checked:selected.size,complete,partial,singleton,absent,
    divergent:Object.keys(divergent).length,withMissing:Object.keys(missing).length}
  return {branches,summary,versions,divergent,missing}
}
function selfTest(){
  const assert=require('node:assert/strict')
  const x='a'.repeat(40),y='b'.repeat(40)
  const a={'experiments/v9/bench.cjs':x,'rival/pack.cjs':y,'v9/grid.cjs':x,'ai/core.js':y}
  const b={'v9/bench.cjs':x,'v9/grid.cjs':y,'ai/core.js':y,'duel/bench.cjs':y}
  const r=audit({b,a,c:{'v9/bench.cjs':x}})
  assert.deepEqual(r.summary,{checked:5,complete:1,partial:1,singleton:1,absent:1,divergent:1,withMissing:4})
  assert.deepEqual(r.missing['economy/run.cjs'],['a','b','c'])
  assert.deepEqual(r.divergent['v9/grid.cjs'],{[x]:['a'],[y]:['b']})
  assert.equal(r.versions['v9/bench.cjs'],x)
  assert.equal(audit({a,b},['experiments/v9/bench.cjs']).summary.divergent,0)
  assert.throws(()=>audit({a,b:{'experiments/v9/grid.cjs':x,'v9/grid.cjs':y}}))
  assert.throws(()=>audit({a,b:{bad:null}}))
  console.log('branch-audit self-test passed')
}
module.exports={audit,required}
if(require.main===module){
  try{
    const [file='-',...paths]=process.argv.slice(2)
    if(file==='--self-test')selfTest()
    else{
      const raw=fs.readFileSync(file==='-'?0:file,'utf8').replace(/^\uFEFF/,'')
      const report=audit(JSON.parse(raw),paths)
      console.log(JSON.stringify(report,null,2))
      process.exitCode=report.summary.divergent?1:0
    }
  }catch(e){console.error(e.message);process.exitCode=2}
}
