'use strict'
// isolated-vm 6 can return callable proxies instead of Reference objects.
// The driver passes ExternalCopy.copyInto handles to Reference.apply.
const fs=require('node:fs'),assert=require('node:assert/strict')
const file=require.resolve('@screeps/driver/lib/runtime/user-vm.js')
assert.equal(require('@screeps/driver/package.json').version,'5.3.0')
assert.equal(require('isolated-vm/package.json').version,'6.1.2')
let s=fs.readFileSync(file,'utf8')
const original=s
for(const k of ['_evalFn','_start','_setStaticTerrainData']){
  const src="context.global.get('"+k+"')", dst="context.global.get('"+k+"',{reference:true})"
  if(s.includes(dst))continue
  assert.equal(s.split(src).length,2,'Check driver source for '+k)
  s=s.replace(src,dst)
}
if(s!==original)fs.writeFileSync(file,s)
console.log('Driver reference mode ready')
