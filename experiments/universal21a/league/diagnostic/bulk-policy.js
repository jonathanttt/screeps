'use strict'
// Batch small home-fleet orders only when a line has accumulated stock
// without queuing, and startup, mining and replacements are already covered.
module.exports=function pairs(original,cap,line,work,metrics,now,policy,j,war){
  if(original>=5||cap<600||line.work<5||line.carry<line.goal*.6||work<12||
    !['reserve','economy','expand'].includes(policy?.mode)||policy.metrics?.threats||
    !j||j.hold||j.floor||j.due||j.coverBid||war?.pause||war?.restart)return original
  const last=metrics?.last
  if(!last||!(last.tick<=now&&now-last.tick<=110&&last.mean>=600&&last.queued<=.05&&metrics.extra>=6))return original
  // Size one new body, not every truck on the line. Let future deficits
  // absorb the surplus through the existing allocation and renewal logic.
  return Math.min(6,Math.floor(cap/100))
}
