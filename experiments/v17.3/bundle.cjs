'use strict'
const fs=require('node:fs'),path=require('node:path')
const names=['tower','safe','policy','v18-adapter']
function bundle(){
  const lines=["'use strict'","const parts={}"]
  for(const n of names){
    const source=fs.readFileSync(path.join(__dirname,n+'.js'),'utf8')
      .replace(/require\('\.\/([\w-]+)\.js'\)/g,"parts['$1']")
    lines.push("parts['"+n+"']=(()=>{const module={exports:{}};",source,"return module.exports})()")
  }
  return lines.concat("module.exports=parts['v18-adapter']","").join('\n')
}
module.exports=bundle
if(require.main===module)fs.writeFileSync(path.join(__dirname,'defense173.js'),bundle())

