((home,parts,otherShards)=>{
  const m=Game.market,r=Game.rooms[home],t=r?.terminal,shard=Game.shard.name;
  if(shard!=='shard3'||!r?.controller?.my)return '請在持有 '+home+' 的 shard3 執行';
  const rooms=Object.values(Game.rooms).filter(x=>x.controller?.my).map(x=>x.name);
  const count=rooms.length,amount=parts*30,own=m.orders;
  const orders={};
  for(const resourceType of ['energy','L','LO','O','GH','GH2O','XGH2O']){
    orders[resourceType]=m.getAllOrders({resourceType},home).filter(o=>o.roomName&&!own[o.id]&&o.amount>0&&
      (!Game.map.hasTerminalConnection||Game.map.hasTerminalConnection(home,o.roomName)));
  }
  function quote(resource,type,n,value){
    let best=null;
    for(const o of orders[resource]){
      if(o.type!==type||o.amount<n||!(o.price>0))continue;
      const fee=m.calcTransactionCost(n,home,o.roomName);
      if(!Number.isFinite(fee)||fee<0)continue;
      const credits=Math.round(n*o.price*1000)/1000;
      if(resource==='energy'&&fee>=n)continue;
      const rank=resource==='energy'?credits/(n-fee):(type==='sell'?credits:-credits)+(value?fee/value:0);
      if(!best||rank<best.rank)best={room:o.roomName,amount:n,available:o.amount,price:o.price,credits,fee,rank};
    }
    if(best)delete best.rank;
    return best;
  }
  const energy=quote('energy','sell',1000),energyPerCredit=energy?(1000-energy.fee)/energy.credits:null;
  const buy=k=>quote(k,'sell',amount,energyPerCredit);
  const market={credits:m.credits,energyPerCredit,LO:buy('LO'),L:buy('L'),GH:buy('GH'),GH2O:buy('GH2O'),XGH2O:buy('XGH2O')};
  return JSON.stringify({tick:Game.time,shard,home,parts,amount,gcl:Game.gcl.level,
    toNext:Math.ceil(Game.gcl.progressTotal-Game.gcl.progress),rooms,otherShards,
    freeIfOtherCountCorrect:Math.max(0,Game.gcl.level-count-otherShards),
    homeRcl:r.controller.level,terminal:t?{active:t.isActive(),energy:t.store.energy||0,free:t.store.getFreeCapacity(),cooldown:t.cooldown}:null,
    quotesOnly:true,ranking:energy?'including freight':'credits only',energy,market,buyO:buy('O'),sellO:quote('O','buy',amount,energyPerCredit)});
})('E53N17',10,0)
