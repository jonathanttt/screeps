'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
function render(){
  const source=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replaceAll('\r\n','\n')
  const html=source('template.html'),anchor='/* NETWORK_SOURCE */'
  assert.equal(html.split(anchor).length,2)
  return html.replace(anchor,()=>source('network.js'))
}
if(require.main===module){
  const [dir,option]=process.argv.slice(2)
  assert(dir&&(!option||option==='--verify'),'node page.cjs <site/v15> [--verify]')
  const file=path.join(dir,'layout.html')
  if(option)assert.equal(fs.readFileSync(file,'utf8').replaceAll('\r\n','\n'),render())
  else {
    fs.mkdirSync(dir,{recursive:true})
    fs.writeFileSync(file,render())
  }
}
module.exports={render}
