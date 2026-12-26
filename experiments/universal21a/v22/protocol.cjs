'use strict'
// Regenerate independently to check all 30 submitted sets before launch.
const fs=require('node:fs'), path=require('node:path')
const {match,hash}=require('./match.cjs')
function protocol(){
  const draw=require('../p/protocol.json')
  const variants=['O','P','V22']
  return {
    engine:'4.4.3',ticks:70000,step:50,variants,
    labels:{'V21.A':'candidate',V10:'V10','V18.C':'Counter+'},
    conditions:'Same map, starts and rivals as V21.P. Three independent games per seed. No fixed random tape for engine execution. No player access to opponent memory.',
    safeMode:'Initial home controller safeMode=20000. Default immunity expires when gameTime >= 20000. Further activations are player decisions.',
    score:draw.G,
    maps:draw.maps.map(({seed,rotation,terrain,starts})=>({
      seed,rotation,terrain,starts,
      programs:Object.fromEntries(variants.map(v=>[v,match(seed,rotation,v).modules.map(hash)]))
    }))
  }
}
if(require.main===module){
  const data=JSON.stringify(protocol(),null,2)+'\n',file=path.join(__dirname,'protocol.json')
  if(process.argv.includes('--write'))fs.writeFileSync(file,data,{flag:'wx'})
  else require('node:assert/strict').equal(JSON.stringify(JSON.parse(fs.readFileSync(file)),null,2)+'\n',data)
}
module.exports={protocol}
