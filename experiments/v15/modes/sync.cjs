'use strict'
// The surrounding UI lives on gh-pages. Keep the candidate decision function
// identical in Node and inside the standalone, file://-compatible page.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
function sync(file,checkOnly){
  assert.equal(path.basename(file),'modes.html')
  const read=name=>fs.readFileSync(name,'utf8').replaceAll('\r\n','\n')
  const site=read(file)
  const source=read(path.join(__dirname,'policy.js')).trimEnd()
  const open='// BEGIN modes/policy.js',close='// END modes/policy.js'
  for(const mark of [open,close])assert.equal(site.split(mark).length,2,'Expected one '+mark)
  assert(site.indexOf(open)<site.indexOf(close))
  assert(!/<\/script/i.test(source),'Unsafe closing tag in source')
  const updated=site.slice(0,site.indexOf(open)+open.length)+'\n'+source+'\n'+site.slice(site.indexOf(close))
  if(checkOnly)assert(site===updated,'Run sync.cjs to embed the current candidate')
  else if(updated!==site)fs.writeFileSync(file,updated)
  return updated
}
if(require.main===module){
  if(!process.argv[2])throw Error('node sync.cjs path/to/v15/modes.html [--check]')
  sync(process.argv[2],process.argv.includes('--check'))
}
module.exports={sync}
