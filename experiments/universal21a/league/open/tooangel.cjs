'use strict'
// Read only tracked blobs from a pinned source tree. Never require a bot
// module in the host's Node process and never include its source in reports.
const {execFileSync}=require('node:child_process'),path=require('node:path')
const assert=require('node:assert/strict'),crypto=require('node:crypto')
const revision='425189d6601ad6ccc048eb9b1229b10634b0bd58'
const tree='5a4886f4ec0bb5d7475c84ae5318dde2bfa5f5d7'
const directory=path.join(__dirname,'../diagnostic/scratch/upstream/tooangel')
function load(root=directory){
  const git=(args,input)=>execFileSync('git',['--no-replace-objects','-C',root,...args],{input,windowsHide:true,maxBuffer:2000000})
  assert.equal(git(['rev-parse',revision+':src']).toString().trim(),tree)
  const list=git(['ls-tree',tree]).toString().trim().split('\n')
    .map(s=>s.match(/^100644 blob ([a-f0-9]{40})\t([\w.-]+)\.js$/)).filter(Boolean)
  assert.equal(list.length,89)
  const bytes=git(['cat-file','--batch'],list.map(a=>a[1]).join('\n')+'\n')
  let n=0
  const modules=Object.create(null)
  for(const [,sha,name] of list){
    const k=bytes.indexOf(10,n)
    const [id,type,size]=bytes.subarray(n,k).toString().split(' ')
    assert.equal(id,sha)
    assert.equal(type,'blob')
    const source=bytes.subarray(k+1,k+1+Number(size))
    n=k+2+Number(size)
    assert.equal(crypto.createHash('sha1').update('blob '+size+'\0').update(source).digest('hex'),sha)
    modules[name]=source.toString('utf8')
    assert(Buffer.from(modules[name]).equals(source))
  }
  assert.equal(n,bytes.length)
  assert(modules.main&&modules.require)
  const digest=crypto.createHash('sha256').update(JSON.stringify(modules)).digest('hex')
  return {modules,source:{author:'TooAngel',revision,tree,digest,count:list.length}}
}
module.exports={load,directory,revision,tree}
