'use strict'
// Alternatives for the same resource share an exclusion group. Budgets
// are integer energy and single-Spawn time remaining after home obligations.
function allocate(options, cash, time){
 let frontier=[{net:0,cost:0,ticks:0,plans:[]}]
 const groups={}
 for(const x of options){
  if(!Number.isFinite(x.net)||x.net<=0||x.cost>cash||x.ticks>time)continue
  if(!groups[x.key])groups[x.key]=[]
  groups[x.key].push(x)
 }
 for(const key of Object.keys(groups)){
  const pool=frontier.slice()
  for(const a of frontier)for(const b of groups[key]){
   const cost=a.cost+b.cost,ticks=a.ticks+b.ticks
   if(cost<=cash&&ticks<=time)pool.push({net:a.net+b.net,cost,ticks,plans:a.plans.concat(b)})
  }
  // Keep states which are not dominated on both budgets and expected income.
  pool.sort((a,b)=>b.net-a.net||a.cost-b.cost||a.ticks-b.ticks)
  frontier=[]
  for(const x of pool)if(!frontier.some(y=>y.cost<=x.cost&&y.ticks<=x.ticks))frontier.push(x)
 }
 return frontier[0]
}
const bodies={cart:'cccccccmmmmmmm',cut:'rrrmmm',guard:'rrrmmm',claim:'qm',mine:'wwwwwcmm'}
function body(role){
 return [...bodies[role]].map(k=>({q:'claim',m:'move',w:'work',c:'carry',r:'ranged_attack'})[k])
}
const price={q:600,w:100,c:50,m:50,r:150}
function cost(role){return [...bodies[role]].reduce((n,k)=>n+price[k],0)}
function candidate(key,kind,roles,income){
 const spend=roles.reduce((n,r)=>n+cost(r),0)
 return {key,kind,roles,income,cost:spend,net:income-spend,ticks:roles.reduce((n,r)=>n+bodies[r].length*3,0)}
}
// A source is valued at the dock. Previously dispatched production is the
// counterfactual. Count each unit of stock once, no credit for denied earnings.
function offers(line,now,end){
 const {key,distance:d,stock,rate,carts,remaining,renew,armed,active}=line
 if(!Number.isFinite(d)||d<=0||d>=end-now||line.blocked)return []
 const out=[],h=end-now,roundTrip=2*d+6
 const carrying=(n,t)=>n*350*Math.max(0,Math.floor(t/roundTrip))
 const supply=stock+Math.min(h,line.life??h)*rate
 const base=Math.min(supply,carrying(carts,h))
 if(!armed||!carts){
  for(let n=1;n<=4;n++){
   const roles=[...(armed?['guard']:[]),...Array(n).fill('cart')]
   const available=h-42*n-(armed?18:0)
   const added=Math.min(supply,carrying(carts,h)+carrying(n,available))-base
   out.push(candidate(key,active?'scale':'collect',roles,Math.floor(added*(armed ? .72 : .94))))
  }
 }
 if(!active&&!line.mining){
  // Ongoing renewal requires an interception before a lone CLAIM can erode the timer.
  const eta=(line.ctrlDistance||d)+30
  const delay=renew?eta+Math.ceil((remaining+eta*Math.max(0,renew-1))/2):Math.max(eta,remaining)
  const mineTime=Math.max(0,h-delay-d-50)
  for(let n=1;n<=3;n++){
   const roles=[...(renew?['cut']:[]),...(armed?['guard']:[]),...Array(n).fill('cart'),...(renew?['claim']:[]),'mine']
   const supplyAfter=stock+mineTime*(renew?6.5:4.5)
   const maxBack=carrying(carts,h)+carrying(n,h-42*n-36)
   const added=Math.max(0,Math.min(supplyAfter,maxBack)-base)
   out.push(candidate(key,renew?'contest':'mine',roles,Math.floor(added*(armed ? .57 : renew ? .72 : .84))))
  }
 }
 return out
}
module.exports={allocate,offers,cost,body}
