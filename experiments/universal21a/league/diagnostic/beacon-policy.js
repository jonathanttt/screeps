'use strict'
// Score the public progress record only. No results, roles, fixed opponent
// names or room coordinates. Unknown, stale and tied readings can abstain.
function update(book,who,level,progress,tick,limits){
  if(!who||!Number.isInteger(level)||level<1||level>8||!Number.isFinite(progress)||tick<=0)return
  let total=progress
  for(let l=1;l<level;l++)total+=limits[l]
  book[who]={at:tick,total}
}
function pick(book,now){
  const fresh=Object.keys(book).filter(k=>now>=book[k].at&&now-book[k].at<=2200&&book[k].at>=1500)
  if(fresh.length<2)return null
  const pace=k=>book[k].total/book[k].at
  fresh.sort((a,b)=>pace(b)-pace(a))
  return pace(fresh[0])>pace(fresh[1])*1.03?fresh[0]:null
}
module.exports={update,pick}
