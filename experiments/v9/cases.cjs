'use strict'
const seeds=require('./seeds.json')
// Keep the original four links stable. Add a free-choice control on every central map.
const ids=[...seeds.map(String),...seeds.slice(0,3).map(n=>n+'-open')]
function parse(id){
  const m=/^([1-9]\d*)(?:-(open|center))?$/.exec(String(id))
  if(!m)throw Error('Use a map seed, optionally followed by -open or -center')
  const seed=Number(m[1])
  return {seed,mode:m[2]||(seed===seeds[3]?'open':'center')}
}
module.exports={ids,parse}
