'use strict'
// One CLAIM covers the whole room. Only credit complete trips available
// to the current crews and charge the full cost of one new reserving creep.
function quote(lines,lead){
  let marginal=0,top=0,idx=-1
  for(const [i,l] of lines.entries()){
    if(!l||l.cycle<=0)continue
    let flow=0
    for(let t=lead+l.cycle;t<=lead+Math.max(0,570-lead);t+=l.cycle){
      const carry=l.cars.reduce((v,x)=>v+(x.life>=t?x.payload:0),0)
      const work=l.diggers.reduce((v,x)=>v+(x.life>=t-l.cycle?x.work:0),0)
      const extra=Math.max(0,Math.min(10*l.cycle,work*2*l.cycle,carry)-5*l.cycle)
      flow+=extra*l.quality
    }
    marginal+=flow
    if(flow>top){top=flow;idx=i}
  }
  return {idx,gain:Math.floor(marginal)-650}
}
// Never take a stale source's revenue as proof for its sister. A first
// expedition can be launched from the home bank after a profitable forecast.
function launch(x){
  return x.safe&&x.time>=0&&x.cycle<=165&&x.net>450&&x.funded>=x.cost&&
    (x.mature||x.firstPair&&x.time>=60&&x.paid<1800)
}
function boost({name,all,info,bids,team,now,cap,credits}){
  if(!info.ctrl||cap<650||credits<650||info.reserved>info.ctrl.cost+20||
     team.some(c=>c.memory.role==='rv'&&(c.spawning||c.ticksToLive>info.ctrl.cost+12)))return
  const lead=info.ctrl.cost+12
  const rows=all.map(l=>l.avoid||!l.d.miners?null:{
    cycle:l.d.cycle,quality:l.d.contested ? .62 : .90,
    cars:l.crew.filter(c=>c.memory.role==='rc').map(c=>({payload:50*c.getActiveBodyparts(CARRY),life:c.ticksToLive})),
    diggers:l.crew.filter(c=>c.memory.role==='rm').map(c=>({work:c.getActiveBodyparts(WORK),life:c.ticksToLive}))})
  const q=quote(rows,lead)
  if(q.gain<=0)return
  const l=all[q.idx]
  bids.push({role:'rv',room:name,body:[CLAIM,MOVE],charge:650,debit:650,d:l.d,
    gain:q.gain,rank:1250+q.gain/4,line:l.source.id,reason:'shared',growth:'claim'})
}
// An established route can invest in the next generation before the lease
// is signed. Charge only the two extra WORK on a miner already being replaced.
function scale({src,receipt,info,cycle,now,cap,safe,credits}){
  if(!safe||cap<650||credits<850||!info.ctrl||cycle>135||!(receipt?.total>=1500)||
     now-receipt.last>Math.max(360,cycle*3))return false
  const active=1100-2*src.cost-info.ctrl.cost
  const vehicles=Math.ceil(10*cycle/Math.min(350,50*Math.floor(cap/100)))-
    Math.ceil(5*cycle/Math.min(350,50*Math.floor(cap/100)))
  return active*5*.82>200+1300+vehicles*Math.min(700,cap)
}
function fleet({cycle,cargo,payload,work,price,steps}){
  if(!work||!cargo||cycle<=0)return 0
  const extra=Math.min(payload,Math.min(10,work*2)*cycle-cargo)
  const trips=Math.floor((1100-steps-45)/cycle)
  if(trips<1||extra<=0)return 0
  return Math.max(0,Math.floor(.80*trips*extra)-price)
}
module.exports={quote,launch,boost,scale,fleet}
