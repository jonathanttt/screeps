'use strict'
// A forward party may leave before the first upgrader. Both home sources
// must already have a miner and the opening must leave local haulage intact.
function launch(x){
  return x.open&&!x.unsafe&&x.adjacent&&x.charge<=300&&x.homeWork>=6&&x.covered&&
    x.cars>=2&&x.invested<600&&x.gain>0&&
    (x.role==='rm'&&!x.invested||x.role==='rc'&&x.invested>0&&!x.capacity)
}
function direct(src,cap,unreserved,threat){
  return cap===300&&unreserved&&!threat&&src.cost>=32&&src.steps>0
}
// Finance a second safe prospect after the first mine has stopped producing.
// Do not repeatedly buy into a losing room or discard the home floor.
function alternate(x){
  return x.lossAge>=0&&x.lossAge<300&&x.since>=500&&x.ready&&x.homeWork>=8&&x.cars>=2&&
    x.open&&x.fresh&&x.adjacent&&!x.unsafe&&!x.tried&&x.gain>600&&x.route!==x.hit
}
module.exports={launch,direct,alternate}
