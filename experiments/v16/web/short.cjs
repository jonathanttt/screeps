'use strict'
// Publish all of the screened candidates. Reuse the existing V14b replay.
// The reference is clipped at T18000 only for this page.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),z=require('node:zlib')
const {gitHash,sha}=require('../../v13/pack.cjs')
const {compact}=require('../../v15/pack.cjs')
const {summarize,rates}=require('./metrics.cjs')
const {check,summary,opening}=require('../policy/rank.cjs')
const shortlist=check(require('../policy/shortlist.json'))
const {seed,start,end,reference}=shortlist
const load=f=>JSON.parse(fs.readFileSync(f))
function clip(r){
  r.frames=r.frames.filter(f=>f.tick<=end)
  assert.equal(r.frames.at(-1).tick,end)
  r.end=end
  for(const p of r.players)p.milestones=Object.fromEntries(Object.entries(p.milestones).filter(([,t])=>t<=end))
  return r
}
function build(dir,verify=false,raw=false){
  const json=path.join(dir,'short.json')
  const prior=verify?load(json):null
  const group={}
  for(const choice of [shortlist.baseline,...shortlist.ranking]){
    const v=choice.variant,base=v==='v14b',record=prior?.[v]
    let bin,sourceHash,r
    if(base){
      bin=fs.readFileSync(path.join(dir,'../v14',reference.file))
      assert.equal(gitHash(bin),reference.git)
      r=JSON.parse(z.gunzipSync(bin));sourceHash=sha(bin)
    }else if(verify){
      assert(record&&/^[a-f0-9]{40}$/.test(record.hash))
      assert.equal(record.path,seed+'-short-'+v+'-'+record.hash.slice(0,10)+'.bin')
      bin=fs.readFileSync(path.join(dir,record.path))
      assert.equal(gitHash(bin),record.hash)
      r=JSON.parse(z.gunzipSync(bin));sourceHash=record.sourceHash
    }
    if(!base&&(!verify||raw)){
      const src=fs.readFileSync(path.join(__dirname,'../runs/short-'+v+'-'+seed+'/results/'+seed+'-open.json'))
      const race=compact(JSON.parse(src))
      if(verify){assert.deepEqual(r,race);assert.equal(sourceHash,sha(src))}
      else{
        r=race;sourceHash=sha(src)
        bin=z.gzipSync(JSON.stringify(r),{level:8})
      }
    }
    assert.deepEqual(summary(r,v),choice)
    assert.deepEqual(opening(r),shortlist.opening)
    const hash=gitHash(bin)
    const name=base?'../v14/'+reference.file:seed+'-short-'+v+'-'+hash.slice(0,10)+'.bin'
    if(!base&&!verify){
      const dest=path.join(dir,name)
      if(!fs.existsSync(dest))fs.writeFileSync(dest,bin,{flag:'wx'})
      assert.equal(gitHash(fs.readFileSync(dest)),hash)
    }
    clip(r)
    const scores=[0,1].map(i=>({...summarize(r,i),window:rates(r,i,start,end)}))
    // Historical V14 did not record the WORK count. Absence is not zero.
    if(base)for(const s of scores)s.from3.zeroWork=s.from4.zeroWork=s.window.zeroWork=null
    group[v]={path:name,hash,sourceHash,size:bin.length,end,summary:scores}
  }
  if(verify)assert.deepEqual(group,prior)
  else fs.writeFileSync(json,JSON.stringify(group,null,2)+'\n')
  console.log(verify?'Verified':'Built','T'+end,Object.keys(group))
}
if(require.main===module)build(path.resolve(process.argv[2]),process.argv.includes('--verify'),process.argv.includes('--raw'))
module.exports={clip,build}
