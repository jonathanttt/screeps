'use strict'
// Decide at the ordinary remote bid, not at map selection. Don't suppress a
// local economic order for more than one short, uninterrupted renewal window.
function decide(mode,state,b,t){
  if(state.done||mode==='Base')return
  if(!b||b.protected||b.cost<=b.bank||b.gain<=0||b.bank<300||b.cost-b.bank>250){
    if(state.line)state.done=true
    return
  }
  if(!state.line){state.line=b.line;state.at=t;state.cost=b.cost;state.bank=b.bank}
  if(state.line!==b.line||t!==state.at+(state.uses||0)||t-state.at>=24){
    state.done=true
    return
  }
  state.uses=(state.uses||0)+1
  if(mode==='Wait')return {reserve:b.cost}
  if(mode==='Fit'){
    state.done=true
    const pairs=Math.floor(b.bank/100)
    return {pairs,cost:pairs*100,gain:Math.floor(b.gain*pairs*100/b.cost)}
  }
  throw Error('unknown choice')
}
module.exports=decide
