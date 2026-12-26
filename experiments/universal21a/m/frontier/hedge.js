
// Both scenarios receive exactly the same policy and prior observations.
const previousInit=init
init=function(){
 previousInit()
 for(const line of Memory.lines){
  const paidRenewal=line.renew>=2
  const liquid=line.stock>=cost('guard')+cost('cart')
  if(!line.booked&&!line.active&&paidRenewal&&liquid&&!Game.rooms[line.key])line.armed=true
 }
}
