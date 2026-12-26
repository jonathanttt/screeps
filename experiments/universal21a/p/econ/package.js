'use strict'
// All alternatives use the same neutral-line counterfactual. Charge the whole
// new body even if some of its life remains after the reservation expires.
// A room pays for a single CLAIM; only the selected source's upside is counted.
function quote({cycle,ctrl,work,cargo,pairs,quality,window,upgrade,support,credit,slots}){
 const roadCost=support.roadCost||0,escortCost=support.escortCost||0
 let best=null
 const horizon=Math.max(0,Math.floor(window||600-ctrl-35))
 const rv=window?0:650,base=Math.min(5,2*work,cargo/cycle)
 for(const road of roadCost?[0,roadCost]:[0]){
  const cadence=Math.max(cycle*.75,cycle-(road?support.savedCycle||0:0))
  for(const escort of escortCost?[0,escortCost]:[0]){
   const reliability=escort?Math.max(quality,Math.min(.95,support.safety||0)):quality
   const aux= (road?support.roadGain||0:0)+(escort?support.escortGain||0:0)
   for(const rm of upgrade&&work<5?[0,650]:[0]){
    const supply=rm?10:Math.min(10,2*work)
    // Only buy useful capacity. Last car can have a smaller body.
    const limit=Math.min(slots*pairs,Math.ceil(Math.max(0,supply*cadence-cargo)/50))
    for(let extra=0;extra<=limit;extra++){
     const rc=extra*100,cost=rv+rm+rc+road+escort
     if(cost>credit||!(rv+rm+rc))continue
     const nextRate=Math.min(supply,(cargo+50*extra)/cadence)
     // Road and escort quotes cover current traffic. Apply their benefits
     // to incremental ore only here, avoiding duplicate baseline credit.
     const marginal=nextRate-Math.min(5,work*2,cargo/cadence)
     const productive=Math.max(0,horizon-(rm?35:0)-extra*6)
     const gain=Math.floor(marginal*reliability*productive)-rv-rm-rc+aux-road-escort
     if(nextRate<=5||nextRate<=base||gain<=0)continue
     if(!best||gain>best.gain)best={rv,rm,rc,road,escort,horizon,cost,gain,next:rv?'rv':rm?'rm':'rc'}
    }
   }
  }
 }
 return best
}
function infrastructure(q,credit){
 const opts=[]
 for(const road of q.roadCost?[0,q.roadCost]:[0])for(const escort of q.escortCost?[0,q.escortCost]:[0]){
  const cost=road+escort
  const gain=(road?q.roadGain:0)+(escort?q.escortGain:0)-cost
  if(gain>0&&cost<=credit)opts.push({rv:0,rm:0,rc:0,road,escort,cost,gain,horizon:0,next:null})
 }
 return opts.sort((a,b)=>b.gain-a.gain)[0]
}
function purchase(state,i,a){
 const b=state.bundle
 if(!a.bundle||!b)return
 if(!i.untilP||i.untilP<=a.at||a.role==='rv'){
  b.started++
  i.untilP=a.at+600
 }
 b.paid+=a.cost
 b[a.role]++
}
module.exports={quote,infrastructure,purchase}
