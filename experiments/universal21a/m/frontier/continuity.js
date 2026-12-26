
// Append-only ablation of the reinvest policy in an isolated benchmark copy.
// Existing lines can bid for a miner's replacement with the same free cash.
const standardLoop=module.exports.loop
module.exports.loop=function(){
 init()
 const s=Object.values(Game.spawns)[0]
 if(!Memory.queue.length&&!s.spawning){
  const cash=capital+Game.rooms[home].storage.store.energy-Memory.spent-reserve
  const options=[]
  for(const l of Memory.lines){
   const k=l.key
   if(!l.active||!l.distance||l.replaced)continue
   const miners=Object.values(Game.creeps).filter(c=>c.name.startsWith('mine_'+k)&&!c.spawning)
   if(miners.length!==1)continue
   const ttl=miners[0].ticksToLive
   const spawn=3*body('mine').length
   // 5 WORK and 2 MOVE on an empty outbound trip. Allow for swamp detours.
   const lead=spawn+Math.ceil(3.35*l.distance)+18
   if(ttl>lead)continue
   const remaining=end-Game.time-Math.max(ttl,lead)-l.distance-5
   const capacity=Object.values(Game.creeps).filter(c=>c.name.startsWith('cart_'+k)&&c.ticksToLive>ttl+l.distance)
     .reduce((n,c)=>n+c.store.getCapacity(RESOURCE_ENERGY),0)
   const rate=Math.min(5,capacity/(2*l.distance+6))
   const net=Math.floor(remaining*rate*.8)-cost('mine')
   options.push({key:k,kind:'replace',net,cost:cost('mine'),ticks:spawn,roles:['mine']})
  }
  for(const a of allocate(options,cash,Math.min(230,end-Game.time)).plans){
   Memory.lines.find(l=>l.key===a.key).replaced=true
   Memory.queue.push([a.key,'mine'])
   console.log('DECISION '+JSON.stringify([Game.time,a.key,a.kind,a.net,a.cost,cash,a.roles]))
  }
 }
 standardLoop()
}
