'use strict'
// Only resize an already selected truck. Don't raise the bid's rank, charge
// another project or finance a new mine based on expected future workers.
function price(b){
  if(!['advance','scale','replace'].includes(b.reason)||!(b.gain>0)||b.bank>=b.price||
    b.bank<300||b.price-b.bank>250)return 'budget'
  if(!b.safe||b.protected||b.contested)return 'unsafe'
  if(!b.proven||b.last==null||b.now-b.last>300)return 'receipts'
  const pairs=Math.floor(b.bank/100)
  // Only count the reserved yield while a live holder can cover construction
  // and a round trip. Never assume the next reservist has already arrived.
  const reserved=b.runway>=pairs*6+b.cycle
  const yieldRate=Math.min(b.work*2,reserved?10:5)
  const gap=Math.floor(yieldRate*b.cycle)-b.capacity
  if(gap<50)return 'covered'
  const gain=Math.floor(b.gain*pairs*100/b.price)
  if(gain<=0)return 'price'
  return {pairs,cost:100*pairs,gain,gap,reserved}
}
module.exports=price
