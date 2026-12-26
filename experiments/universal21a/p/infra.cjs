'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
function apply(base){
 const m={...base,pInfra:fs.readFileSync(path.join(__dirname,'infra/offer.js'),'utf8').replaceAll('\r\n','\n')}
 const patch=(key,from,to)=>{
  assert.equal(m[key].split(from).length,2,key+' hook '+from)
  m[key]=m[key].replace(from,()=>to)
 }
 for(const k of ['u18remote','he_u18remote']){
  patch(k,'if (truck && c.store[E]) c.transfer(truck, E)',`if (truck && c.store[E]) c.transfer(truck, E)
    else if (require('pInfra').pave(c))return`)
  patch(k,'const bids=[],groups={},fleet=[]',`require('pInfra').stats(n)
 const bids=[],groups={},fleet=[]`)
 }
 // Preserve emergency response, the force limit and the rolling spend cap.
 // A funded convoy gets priority over speculative raids. A redirected guard
 // satisfies the bid without charging the investment budget a second time.
 patch('block','const exposed=active.has(name)||clients.length>0',`const funded=Memory.pInfra?.requests?.[name]?.until>=now&&clients.length>0
   const exposed=active.has(name)||clients.length>0`)
 patch('block','traffic>=(counter?120:245)||assets>230?1:0','funded||traffic>=(counter?120:245)||assets>230?1:0')
 patch('block','bids.push({name,tag,danger,retaliate,score})','bids.push({name,tag,danger,retaliate,funded,score:score+(funded?3800:0)})')
 patch('block','require(\'leanBank\').bid(cost)',`if(next?.funded&&cost>Memory.pInfra.requests[dest].cost)return
 require('leanBank').bid(cost)`)
 patch('block','s.reason=tag',`if(next?.funded)require('pInfra').purchased(dest,cost)
 s.reason=tag`)
 return m
}
module.exports={apply}
