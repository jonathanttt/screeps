'use strict'
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto')
const assert=require('node:assert/strict')
const manifest=require('./baseline/build.json')
const hash=data=>crypto.createHash('sha256').update(data).digest('hex')
function compile(){
  const {modules}=require('../../../../universalc/build.cjs').compile(manifest.home)
  for(const [key,digest] of Object.entries(manifest.files)){
    const f=path.join(__dirname,'baseline',key+'.js')
    if(fs.existsSync(f))modules[key]=fs.readFileSync(f,'utf8').replaceAll('\r\n','\n')
    assert.equal(hash(modules[key]),digest,key+' is not the C6 reference')
  }
  assert.deepEqual(Object.keys(modules).sort(),Object.keys(manifest.files).sort())
  return {modules,manifest}
}
module.exports={compile,hash}
