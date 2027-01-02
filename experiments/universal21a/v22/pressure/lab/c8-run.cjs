'use strict'
// Use the same fixture, event ledger and assertions as C7. Add only observer
// fields outside the sandbox, retaining the original candidate digest.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
function runner(limit=1800,port=39892){
  assert([1800,4000].includes(limit)&&[39892,39893].includes(port))
  const src=fs.readFileSync(require.resolve('./outpost.cjs'),'utf8').replaceAll('\r\n','\n')
  const frame='frames.push({tick,...totals,stock,primary:'
  assert.equal(src.split(frame).length,2)
  const code=src.slice(0,src.indexOf('if(require.main===module)'))
    .replace('const limit=1800','const limit='+limit)
    .replace('port:39892','port:'+port)
    .replace("release.version+'-'","release.version+"+JSON.stringify(limit===1800?'-':'-'+limit+'-'))
    .replace(frame,
    'frames.push({tick,...totals,stock,capacity:st.capacity,capital:st.capital||null,extensions:list.filter(o=>mine(o)&&o.type==="extension").length,primary:')
  return new Function('require','__dirname',code+'\nreturn run')(require,__dirname)
}
if(require.main===module){
  assert(process.execArgv.includes('--no-node-snapshot'))
  fs.mkdirSync(path.join(__dirname,'scratch','outpost'),{recursive:true})
  const old=process.argv[4]==='c7',limit=Number(process.argv[3]||1800)
  assert(!old||limit===4000)
  runner(limit,old?39893:39892)('Surplus',process.argv[2],require(old?'./c7.cjs':'./c8.cjs').release()).catch(e=>{console.error(e);process.exitCode=1})
}
module.exports={runner}
