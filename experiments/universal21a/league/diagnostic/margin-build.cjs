'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
function apply(original){
  const m={...original}
  for(const name of ['contest','margin'])m[name]=fs.readFileSync(require.resolve('./'+name+'-policy.js'),'utf8').replaceAll('\r\n','\n')
  function replace(k,mark,value){
    assert.equal(m[k].split(mark).length,2)
    m[k]=m[k].replace(mark,()=>value)
  }
  const own='const own=Object.values(Game.creeps)'
  replace('iCampaign',own,own+"\n require('margin').record(own)")
  const guard='a.guards=guards;a.protected=false'
  replace('press',guard,guard+"\n    require('contest').sight(a,point,now)")
  const choice='pick(book,now,new Set(units.map(c=>c.memory.target)),n=>Game.map.getRoomLinearDistance(sp.room.name,n))'
  replace('press',choice,"require('margin').choose("+choice+",sp,own,book,now)")
  replace('press','  b.attempts++','  b.hitsOnBuy=b.hits\n  b.attempts++')
  for(const k of ['press','iCampaign','margin','contest'])new Function('module','require',m[k])
  return m
}
module.exports={apply}
