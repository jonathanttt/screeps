'use strict'
// Same historical siege, isolated per package. Preserve previous results.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const mode=process.argv[2],old=mode==='c6'
assert(['c6','live22'].includes(mode)&&process.execArgv.includes('--no-node-snapshot'))
const base=require('./base.cjs').compile()
const release=old?{modules:base.modules,version:base.manifest.version}:require('./live22.cjs').release()
const dir=path.join(__dirname,'scratch','siege-'+release.version)
fs.mkdirSync(dir,{recursive:true})
process.argv.splice(2,Infinity,old?'BASE':'TEST','900',old?'39927':'39928',old?'-':'live22.cjs','siege')
let src=fs.readFileSync(require.resolve('./run.cjs'),'utf8').replaceAll('\r\n','\n')
for(const [key,to] of [
  ["require(path.resolve(__dirname,patch)).apply(baseline.modules,home)","release.modules"],
  ["const scratch=path.join(__dirname,'scratch'),results=path.join(__dirname,'results')","const scratch=dirPath,results=dirPath"],
  ['if(!status?.ok', 'if(status?.industryError)throw Error(status.industryError);if(!status?.ok'],
  ['const frame={tick,','const frame={tick,industry:status.v22?.industry,']
]){
  assert.equal(src.split(key).length,2)
  src=src.replace(key,()=>to)
}
new Function('require','__dirname','dirPath','release',src)(require,__dirname,dir,release)
