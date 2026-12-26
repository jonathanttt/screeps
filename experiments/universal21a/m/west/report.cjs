'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {modes,scenarios,limit,orders}=require('./plan.cjs')
const file=f=>path.join(__dirname,f)
const labels={hold:'不出西線',single:'單車取貨',haul:'雙車取貨',claim:'直接搶約',escort:'護航取貨',raid:'攔車取貨',cut:'斷續約＋雙車',lean:'斷續約＋單車',cover:'斷續約＋護航',combined:'斷續約＋護航＋攔車'}
function validate(d){
 const {scenario,mode,us,them,trace}=d
 assert.equal(d.duration,limit)
 assert.equal(trace.length,limit/100)
 assert.equal(d.engine,'4.4.3')
 assert(us.stock+them.stock<=3930)
 assert(us.ownFresh+them.fresh-them.ownFresh<=us.harvest)
 assert(them.ownFresh+us.fresh-us.ownFresh<=them.harvest)
 assert(us.held+them.held<=limit)
 for(const [i,s] of [us,them].entries()){
  assert.equal(s.net,s.home-s.spent)
  assert.equal(s.home,s.stock+s.fresh+s.extra)
  assert.equal(s.spent,s.orders.reduce((a,x)=>a+x[2],0))
  assert.equal(s.orders.length,orders(mode,scenario==='defend',i===0).length)
  if(!i)assert(s.orders.every(x=>x[2]<=700))
  assert(s.peak>=Math.max(0,-s.net))
  let prev=0
  for(const [j,row] of trace.entries()){
   assert.equal(row[0],100*(j+1))
   const [cash,net,stock,fresh,self]=row[i+1]
   assert(cash>=prev&&self<=fresh&&cash===fresh+stock+row[i+1][7])
   assert.equal(cash-net,s.orders.filter(x=>x[0]<=row[0]).reduce((a,x)=>a+x[2],0))
   prev=cash
  }
  assert.deepEqual(trace.at(-1)[i+1],[s.home,s.net,s.stock,s.fresh,s.ownFresh,s.held,s.harvest,s.extra])
 }
}
function rowsFor(data){
 return data.map(d=>{
  const {scenario,mode,us:s,them,trace}=d
  const base=data.find(x=>x.scenario===scenario&&x.mode==='hold')
  assert(base&&base.them.home>0)
  const denied=base.them.home-them.home
  return {scenario,mode,home:s.home,stock:s.stock,extra:s.extra,newIncome:s.fresh,selfMined:s.ownFresh,otherMined:s.fresh-s.ownFresh,
   cost:s.spent,net:s.net,minedLessCost:s.fresh-s.spent,netPerTick:s.net/limit,last500NewRate:(s.fresh-trace[9][1][3])/500,
   peak:s.peak,breakEven:s.paid||null,spawnTicks:s.spawnTicks,opposingDelivery:them.home,denied,
   marginVsHold:s.net+denied,held:s.held,firstHold:s.firstHold,firstDelivery:s.firstDelivery,
   attacksOnReservation:s.ctlAttack,hitsOnHaulers:s.truckHits,hitsOnClaim:s.claimHits,lost:s.lost}
 })
}
function compile(preview){
 const data=[]
 for(const mode in modes)for(const scenario of scenarios){
  const src=file('data/'+scenario+'-'+mode+'.json')
  if(preview&&!fs.existsSync(src))continue
  const d=JSON.parse(fs.readFileSync(src,'utf8'))
  assert.equal(d.scenario,scenario);assert.equal(d.mode,mode)
  validate(d)
  data.push(d)
 }
 assert.equal(new Set(data.map(d=>d.fingerprint)).size,1)
 const hash=require('node:crypto').createHash('sha256').update(['bench.cjs','policy.js','terrain.json','plan.cjs'].map(x=>fs.readFileSync(file(x),'utf8').replaceAll('\r\n','\n')).join('\n')).digest('hex')
 assert.equal(data[0].fingerprint,hash)
 const rows=rowsFor(data)
 if(!preview){
  assert.equal(rows.length,Object.keys(modes).length*scenarios.length)
  assert(rows.some(a=>a.hitsOnHaulers>0))
  assert(rows.some(a=>a.held>0&&a.selfMined>0))
  assert(rows.some(a=>a.attacksOnReservation>0))
 }
 const dir=file(preview?'../scratch':'../report')
 fs.mkdirSync(dir,{recursive:true})
 const csv=[Object.keys(rows[0]).join(','),...rows.map(r=>Object.values(r).join(','))].join('\n')+'\n'
 fs.writeFileSync(path.join(dir,'west.csv'),csv)
 fs.writeFileSync(path.join(dir,'west.html'),fs.readFileSync(file('template.html'),'utf8').replace('/*STYLE*/',fs.readFileSync(file('../frontier/template.html'),'utf8').split('<style>')[1].split('</style>')[0]).replace('/*DATA*/',()=>JSON.stringify({labels,rows,data})))
 console.table(rows.map(({scenario,mode,net,stock,newIncome,peak,denied,held})=>({scenario,mode,net,stock,newIncome,peak,denied,held})))
}
if(require.main===module)compile(process.argv.includes('--preview'))
module.exports={validate,rowsFor}
