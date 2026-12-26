'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {chromium}=require('../../../../v14-parts/preview/node_modules/playwright-core')
const live=process.argv.includes('--live')
const root=path.resolve(__dirname,process.argv.includes('--preview')?'scratch/preview':'../../../../pages-frontier/v21j')
const server=require('node:http').createServer((req,res)=>{
 const f=path.basename(new URL(req.url,'http://localhost').pathname)||'index.html'
 const file=path.join(root,f)
 if(!fs.existsSync(file)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.bin':'application/octet-stream'})[path.extname(file)])
 fs.createReadStream(file).pipe(res)
})
async function run(){
 if(!live)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const loc=live?'https://jonathanttt.github.io/screeps/v21j/':'http://127.0.0.1:'+server.address().port+'/'
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']})
 try{
 const p=await b.newPage({viewport:{width:1280,height:1060}}),errors=[]
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 const ready=async()=>{
   await p.waitForFunction(()=>document.body.getAttribute('aria-busy')==='false',null,{timeout:15000})
   assert.equal(await p.locator('#error').textContent(),'')
   assert(await p.locator('#clock').textContent())
 }
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')))
 const records=manifest.rounds
 const full=!process.argv.includes('--preview')
 const variants=new Set(records.map(r=>r.variant))
 if(full){
   assert.equal(records.length,6)
   assert.equal(variants.size,2)
   assert(variants.has('J')&&variants.has('I4'))
   assert.equal(new Set(records.map(r=>r.variant+':'+r.seed)).size,6)
 }
 const all=records
 const first=records.find(r=>r.variant==='J'&&r.i===0)||records[0]
 const url=(r,t=10000)=>loc+'#'+[r.variant,r.seed,r.i,t,4].join('/')
 await p.goto(url(first))
 await ready()
 assert.equal(await p.inputValue('#zoom'),'4')
 const data=async id=>p.locator('#'+id+' tbody tr').evaluateAll(rows=>rows.map(tr=>[...tr.cells].map(c=>c.textContent)))
 const parse=s=>Number(s.replaceAll(',',''))
 const audit=await data('bridgeRows')
 assert.equal(audit.length,variants.size)
 for(const row of audit){
   const a=row.slice(1).map(parse)
   assert.equal(a.slice(0,6).reduce((x,y)=>x+y,0),a[6])
   assert.equal(a[6]+a[7],a[8])
 }
 assert.equal((await data('byMap')).length,variants.size)
 const scores=(s,l)=>[l.liquid,s.upgrades,l.creepValue+l.spawningValue,l.builtValue,l.liquid+s.upgrades+(l.creepValue+l.spawningValue+l.builtValue)/2]
 const value=(r,player='V21.A')=>{
    const i=r.players.findIndex(q=>q.version===player)
    return scores(r.players[i].stats,r.ledger[i]).at(-1)
 }
 const standings=await data('leaders')
 assert.equal(standings.length,variants.size)
 for(const [v,metric,gap,gap3,wins,wins3,firsts] of standings){
   const sample=records.filter(r=>v.startsWith(r.variant+' '))
   assert(sample.length)
   assert.equal(parse(metric),sample.reduce((t,r)=>t+value(r),0))
   assert.equal(parse(gap),sample.reduce((t,r)=>t+value(r)-value(r,'V10'),0))
   assert.equal(parse(gap3),sample.reduce((t,r)=>t+value(r)-value(r,'V18.C'),0))
   assert.equal(parseInt(wins),sample.filter(r=>value(r)>value(r,'V10')).length)
   assert.equal(parseInt(wins3),sample.filter(r=>value(r)>value(r,'V18.C')).length)
   assert.equal(parseInt(firsts),sample.filter(r=>value(r)>Math.max(value(r,'V10'),value(r,'V18.C'))).length)
 }
 for(const counts of await data('splits')){
   const overall=standings.find(a=>a[0].startsWith(counts[0]+' '))
   assert.equal(counts.slice(1).reduce((x,n)=>x+parse(n),0),parse(overall[2]))
 }
 await p.locator('#evolution summary').click()
 await p.check('#cumulative')
 await p.selectOption('#baseline','I4')
 if(variants.has('I4'))assert((await data('splits')).find(a=>a[0]==='I4').slice(1).every(x=>parse(x)===0))
 await p.selectOption('#baseline','V10')
 await p.uncheck('#cumulative')
 for(const v of new Set(all.map(r=>r.variant))){
   await p.click('#groups [data-v="'+v+'"]');await ready()
   assert(p.url().includes('#'+v+'/'))
   for(const match of all.filter(r=>r.variant===v)){
     if(await p.inputValue('#seed')!==String(match.seed)){await p.selectOption('#seed',String(match.seed));await ready()}
     await p.locator('#marks button').last().click()
     assert.equal(p.url(),url(match,match.n))
     assert.equal(+await p.locator('#slider').getAttribute('max'),match.n)
     for(const key of ['#flow','#spending','#work','#ranking','#phase','#decision','#mission'])assert((await p.locator(key).textContent()).trim().length,key)
     const i=match.players.findIndex(s=>s.version==='V21.A')
     const a=match.account.sides[i]
     const cost=match.orders.reduce((q,o)=>q+o.cost,0)
     assert.equal(parse(await p.locator('#mission .stats strong').first().textContent()),cost)
     assert.equal((await data('orders')).length,match.orders.length)
     assert.equal((await data('battleNow')).length,match.account.combat.flat().filter(c=>c.strikes).length)
     assert.equal(a.raidCost+a.escortCost+a.truckCost,match.orders.filter(o=>o.tag!=='recon').reduce((q,o)=>q+o.cost,0))
     const report=await data('spending'),assets=await data('assets')
     for(const [j,name] of ['V21.A','V10','V18.C'].entries()){
       const i=match.players.findIndex(q=>q.version===name)
       const s=match.cost[i],cap=s.spawn+s.upgrade+s.build+s.repair+s.tower
       const expected=[s.upgrade,s.homeCars,s.remoteCars,s.upgraderSpawn,s.spawn-s.cars-s.upgraderSpawn,s.build+s.repair+s.tower,cap]
       assert.deepEqual(report[j].slice(1,8).map(parse),expected)
       assert.deepEqual(assets[j].slice(1).map(parse),scores(match.players[i].stats,match.ledger[i]))
     }
     assert.equal(await p.isVisible('#policy'),v==='J')
     if(v==='J'){
       assert((await p.locator('#traceTags button').count())>0)
       const orders=match.policy.spawns.filter(([,role,,due])=>due||role==='escort')
       const shown=await data('starts')
       assert.equal(shown.length,orders.length)
       for(const [idx,[t,role,why,due,reserve,eta,duration]] of orders.entries()){
         const row=shown[idx]
         assert.equal(parse(row[4]),reserve)
         assert.equal(parse(row[6]),duration)
         if(role===due&&eta!=null)assert.equal(parse(row[7]),eta-duration)
         else assert.equal(row[7],'—')
       }
       await p.locator('#traceTags button').last().click()
       assert.match(await p.textContent('#policyNow'),/預留能源/)
       await p.click('#policyBand')
       assert(Math.abs(+await p.inputValue('#slider')-match.n/2)<100)
     }
     assert.equal(await p.locator('#changes button').count(),match.switches.length)
     assert.equal(await p.locator('#phase b').textContent(),match.switches.at(-1).phase+' 經濟')
     if(match.switches.length>1){
       const change=match.switches[1]
       await p.locator('#changes button').nth(1).click()
       assert.equal(+await p.inputValue('#slider'),Math.ceil(change.tick/50)*50)
       assert.equal(await p.locator('#phase b').textContent(),change.phase+' 經濟')
     }
   }
 }
 await p.goto(url(first))
 await ready()
 for(const k of ['value','military','damage','hurt','cash','units','buildings','rate','cost.spawn','flow.transit','upgrades'])await p.selectOption('#metric',k)
 await p.click('#world')
 assert.equal(await p.inputValue('#zoom'),'-1')
 await p.click('#world')
 assert.equal(await p.inputValue('#zoom'),'4')
 await p.click('#trend')
 assert(Math.abs(+await p.inputValue('#slider')-first.n/2)<100)
 await p.click('#play')
 await p.waitForFunction(()=>Number(document.querySelector('#slider').value)>10150)
 await p.click('#play')
 assert.equal(await p.textContent('#play'),'播放')
 await p.locator('#slider').blur()
 await p.keyboard.press('ArrowRight')
 assert.equal(+await p.inputValue('#slider')%50,0)
 if(variants.has('I4')&&first.variant!=='I4'){
    await p.click('#compare');await ready()
    assert(p.url().includes('#I4/'))
    await p.click('#compare');await ready()
    assert(p.url().includes('#J/'))
    assert.match(await p.textContent('#overlayText'),/I4/)
 }
 await p.selectOption('#order','upgrades')
 await p.selectOption('#scope',String(first.seed))
 await p.selectOption('#at','6000')
 for(const [name,metric] of await data('leaders')){
   const r=records.find(r=>name.startsWith(r.variant+' ')&&r.seed===first.seed)
   const i=r.players.findIndex(q=>q.version==='V21.A')
   assert.equal(parse(metric),r.splits.find(s=>s.tick===6000).scores[i].upgrades)
 }
 await p.locator('#leaders button').first().click()
 await ready()
 assert.equal(+await p.inputValue('#slider'),6000)
 const js=records.filter(r=>r.variant==='J')
 if(js.length){
   assert.equal(await p.locator('#highlights button').count(),js.length)
   const plateaus=await data('outages')
   assert.equal(plateaus.length,js.length)
   for(const row of plateaus){
     const pair=records.filter(q=>q.seed===+row[0])
     for(const [variant,col] of [['J',1],['I4',3]]){
       const r=pair.find(q=>q.variant===variant)
       if(!r)continue
       assert.equal(parse(row[col]),r.plateau.length)
       assert.equal(r.plateau.length,r.plateau.end-r.plateau.start)
     }
   }
   const totals=await data('policySum')
   const jobs=await data('byRole')
   assert.equal(jobs.length,js.length)
   for(const x of jobs){
      const policy=js.find(r=>String(r.seed)===x[0]).policy
      assert.equal(parse(x[4]),policy.reasons.escort||0)
      assert.equal(parse(x[5]),policy.reasons['escort-roi']||0)
   }
   assert.equal(totals.length,js.length)
   for(const row of totals){
     const q=js.find(r=>row[0].startsWith(String(r.seed)))
     const ours=q.account.sides[q.players.findIndex(p=>p.version==='V21.A')]
     assert.deepEqual([row[1],row[2],row[4],row[5],row[6]].map(parse),[q.policy.floorTicks,q.policy.reserveTicks,ours.escortCount,ours.escortCost,ours.raidCost])
   }
   for(const against of ['I4','V10','V18.C']){
     await p.selectOption('#ref',against)
     for(const at of [6000,20000]){
       await p.selectOption('#until',String(at))
       const values=await data('accounts')
       assert.equal(values.length,js.length+1)
       let sum=0
       const atValue=(r,v)=>{
         const f=r.splits.find(q=>q.tick===at)
         const i=r.players.findIndex(p=>p.version===v)
         return scores(f.scores[i],f.ledger[i]).at(-1)
       }
       for(const row of values.slice(0,-1)){
         const q=js.find(r=>row[0].startsWith(String(r.seed)))
         const b=against==='I4'?records.find(s=>s.variant==='I4'&&s.seed===q.seed):q
         const gap=atValue(q,'V21.A')-atValue(b,against==='I4'?'V21.A':against)
         sum+=gap
         assert.equal(parse(row.at(-1)),gap)
       }
       assert.equal(parse(values.at(-1).at(-1)),sum)
     }
   }
   await p.locator('#highlights button').last().click()
   await ready()
   assert(p.url().includes('#J/'))
   assert.equal(+await p.inputValue('#slider'),20000)
 }
 const spent=await data('combatTotals')
 for(const row of spent){
   const list=all.filter(r=>row[0].startsWith(r.variant+' '))
   const totals=list.map(r=>r.account.sides[r.players.findIndex(p=>p.version==='V21.A')])
   assert.deepEqual(row.slice(1,3).map(parse),['raidCost','escortCost'].map(k=>totals.reduce((s,q)=>s+q[k],0)))
 }
 for(const v of variants){
   await p.selectOption('#combatCase',v)
   const expected=records.filter(r=>r.variant===v).flatMap(r=>r.account.combat.flat().filter(c=>c.strikes>0))
   const rows=await data('combatRows')
   assert.equal(rows.reduce((s,x)=>s+(parse(x[5])||0),0),expected.reduce((s,c)=>s+c.damage,0))
   assert.equal(rows.reduce((s,x)=>s+(parse(x[7])||0),0),expected.reduce((s,c)=>s+c.removed,0))
 }
 for(const width of [1280,970,805,720,390,320]){
   await p.setViewportSize({width,height:920})
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Overflow '+width)
   assert(!/NaN|undefined|Infinity/.test(await p.innerText('main')))
 }
 assert.deepEqual(errors,[])
 console.log('V21.J Edge OK',loc,all.length,'games, policy, spawns, combat, assets, three-way results, 320–1280px')
 }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
