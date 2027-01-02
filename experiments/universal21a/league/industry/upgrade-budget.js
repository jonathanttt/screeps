'use strict'
// 10 WORK total, always spending ten upgrade energy on productive ticks.
// Compare equal progress at the unboosted exchange rate. No market intents.
function rank({productive,market,build=0,cohorts=1,freight=0,workers=1}) {
  if(![1,2].includes(workers)||!Number.isInteger(productive)||productive<0||productive>1500||
    !Number.isInteger(cohorts)||cohorts<1||![build,freight].every(n=>Number.isFinite(n)&&n>=0))throw Error('invalid forecast')
  const rows=Object.entries({GH:workers===2?4:5,GH2O:8,XGH2O:10}).map(([id,extra])=>{
    const q=market?.[id],v=market?.energyPerCredit
    const valid=q?.amount===300&&Number.isFinite(q.price)&&q.price>0&&Number.isFinite(q.fee)&&q.fee>=0&&Number.isFinite(v)&&v>0
    const cap=productive*extra-200-freight-build/cohorts
    const delivered=valid?300*q.price*v+q.fee:null
    const affordable=valid&&Number.isFinite(market.credits)&&market.credits>=300*q.price
    const net=valid?cap-delivered:null
    return {id,extra:productive*extra,cap,delivered,affordable,net}
  })
  const best=rows.filter(x=>x.affordable&&x.net>0).sort((a,b)=>b.net-a.net)[0]
  return {rows,choice:best?.id||'wait'}
}
module.exports={rank}
