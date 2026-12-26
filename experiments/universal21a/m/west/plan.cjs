'use strict'
const body={cart:'cccccccmmmmmmm',claim:'qm',mine:'wwwwwcmm',escort:'rrrmmm',raid:'rrrmmm',cut:'rrrmmm',guard:'rrrmmm',renew:'qqqmmm'}
const same={c:'carry',m:'move',w:'work',q:'claim',r:'ranged_attack'}
const modes={
 hold:[],
 single:['cart'],
 haul:['cart','cart'],
 claim:['cart','claim','cart','mine'],
 escort:['escort','cart','cart'],
 raid:['raid','cart','cart'],
 cut:['cut','cart','claim','cart','mine'],
 lean:['cut','cart','claim','mine'],
 cover:['cut','escort','cart','claim','cart','mine'],
 combined:['cut','escort','cart','claim','cart','raid','mine']
}
const scenarios=['renew','defend']
function order(type,at=1){
 return {role:type==='renew'?'claim':type,at,body:[...body[type]].map(c=>same[c])}
}
function orders(mode,guarded,ours){
 if(!ours)return [...(guarded?[order('guard')]:[]),order('cart'),order('cart'),order('renew',300),order('renew',840)]
 const q=modes[mode].map(r=>order(r))
 if(q.some(o=>o.role==='claim'))q.push(order('claim',655),order('claim',1210))
 return q
}
module.exports={modes,scenarios,orders,limit:1500}
