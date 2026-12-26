'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {chromium}=require('../../../../v14-parts/preview/node_modules/playwright-core')
const live=process.argv.includes('--live')
const root=path.resolve(__dirname,process.argv.includes('--preview')?'scratch/preview':'../../../../pages-frontier/v21h')
const server=require('node:http').createServer((req,res)=>{
 const f=path.basename(new URL(req.url,'http://localhost').pathname)||'index.html'
 const file=path.join(root,f)
 if(!fs.existsSync(file)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.bin':'application/octet-stream'})[path.extname(file)])
 fs.createReadStream(file).pipe(res)
})
async function run(){
 if(!live)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const loc=live?'https://jonathanttt.github.io/screeps/v21h/':'http://127.0.0.1:'+server.address().port+'/'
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
   assert.equal(records.length,27)
   assert.equal(variants.size,9)
   assert.equal(manifest.pilots.length,1)
   assert.equal(manifest.attacks.length,6)
   assert.deepEqual(require('./planner.cjs').summarize(records),manifest.planner)
 }
 const first=records.find(r=>r.variant==='H8'&&r.i===0)||records[0]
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
 if(full)assert.equal((await data('prefixTable')).length,21)
 const scores=(s,l)=>[l.liquid,s.upgrades,l.creepValue+l.spawningValue,l.builtValue,l.liquid+s.upgrades+(l.creepValue+l.spawningValue+l.builtValue)/2]
 const value=(r,player='V21.A')=>{
    const i=r.players.findIndex(q=>q.version===player)
    return scores(r.players[i].stats,r.ledger[i]).at(-1)
 }
 const standings=await data('leaders')
 assert.equal(standings.length,variants.size)
 for(const [v,metric,gap] of standings){
   const sample=records.filter(r=>v.startsWith(r.variant+' '))
   assert(sample.length)
   assert.equal(parse(metric),sample.reduce((t,r)=>t+value(r),0))
   assert.equal(parse(gap),sample.reduce((t,r)=>t+value(r)-value(r,'V10'),0))
 }
 for(const counts of await data('splits')){
   const overall=standings.find(a=>a[0].startsWith(counts[0]+' '))
   assert.equal(counts.slice(1).reduce((x,n)=>x+parse(n),0),parse(overall[2]))
 }
 await p.check('#cumulative')
 await p.selectOption('#baseline','H0')
 if(variants.has('H0'))assert((await data('splits')).find(a=>a[0]==='H0').slice(1).every(x=>parse(x)===0))
 await p.selectOption('#baseline','V10')
 await p.uncheck('#cumulative')
 for(const v of variants){
   await p.click('#groups [data-v="'+v+'"]');await ready()
   assert(p.url().includes('#'+v+'/'))
   for(const match of records.filter(r=>r.variant===v)){
     if(await p.inputValue('#seed')!==String(match.seed)){await p.selectOption('#seed',String(match.seed));await ready()}
     await p.locator('#marks button').last().click()
     assert.equal(p.url(),url(match,match.n))
     assert.equal(+await p.locator('#slider').getAttribute('max'),match.n)
     for(const key of ['#flow','#spending','#work','#ranking','#phase','#decision'])assert((await p.locator(key).textContent()).trim().length,key)
     const report=await data('spending'),assets=await data('assets')
     for(const [j,name] of ['V21.A','V10','V18.C'].entries()){
       const i=match.players.findIndex(q=>q.version===name)
       const s=match.cost[i],cap=s.spawn+s.upgrade+s.build+s.repair+s.tower
       const expected=[s.upgrade,s.homeCars,s.remoteCars,s.upgraderSpawn,s.spawn-s.cars-s.upgraderSpawn,s.build+s.repair+s.tower,cap]
       assert.deepEqual(report[j].slice(1,8).map(parse),expected)
       assert.deepEqual(assets[j].slice(1).map(parse),scores(match.players[i].stats,match.ledger[i]))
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
 for(const k of ['value','cash','units','buildings','rate','cost.spawn','flow.transit','upgrades'])await p.selectOption('#metric',k)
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
 if(variants.has('H1')&&first.variant!=='H1'){
    await p.selectOption('#compare','H1');await ready()
    assert.match(await p.textContent('#overlayText'),/H1/)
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
 if(manifest.planner){
   assert.equal((await data('folds')).length,4)
   await p.locator('#folds button').first().click()
   await ready()
   assert.equal(+await p.inputValue('#slider'),20000)
 }
 if(records.some(r=>r.fleetSummary)){
   for(const w of ['total','late']){
     await p.selectOption('#fleetWindow',w)
     const report=await data('fleetRows')
     for(const [name,short,gate,work,sole] of report){
       const r=records.find(r=>r.variant==='H0'&&name.includes(r.seed))
       const c=r.fleetSummary[w]
       assert.deepEqual([short,gate,work,sole].map(parse),[c.short,c.gate,c.fullWork,c.sole])
     }
   }
   await p.locator('#fleetRows button').first().click()
   await ready()
   assert.equal(+await p.inputValue('#slider'),10000)
   assert(await p.isVisible('#blocker'))
 }
 if(manifest.pilots?.length&&records.some(r=>r.variant==='H0'&&r.i===2)){
   await p.locator('#pilotRows button').last().click();await ready()
   assert(p.url().includes('#J/673934/2/10000/'))
   assert.equal(await p.inputValue('#compare'),'H0')
   await p.locator('#marks button').last().click()
   assert.equal(parse((await data('assets'))[0].at(-1)),value(manifest.pilots[0]))
 }
 if(manifest.attacks?.length){
   const rows=await data('raidRows')
   assert.equal(rows.length,manifest.attacks.length*2)
   for(const [name,target,orders,hit,hurt,deaths] of rows){
     const r=manifest.attacks.find(m=>name.startsWith(m.variant)&&name.includes(m.seed))
     const n=target==='V10'?1:0
     const j=r.players.findIndex(p=>p.version===(n?'V10':'V21.A'))
     assert.equal(+orders,r.duel.orders.filter(o=>o.dest===n).length)
     assert.equal(parse(hurt),r.ledger[j].damage)
     assert.equal(parse(deaths),r.ledger[j].attackDeaths)
   }
   for(const r of manifest.attacks){
     await p.goto(url(r))
     await ready()
     await p.locator('#marks button').last().click()
     assert.equal(p.url(),url(r,r.n))
     assert(await p.isVisible('#raidFrame'))
     assert.equal(parse((await data('assets'))[0].at(-1)),value(r))
   }
 }
 for(const width of [1280,970,805,720,390,320]){
   await p.setViewportSize({width,height:920})
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Overflow '+width)
   assert(!/NaN|undefined|Infinity/.test(await p.innerText('main')))
 }
 assert.deepEqual(errors,[])
 console.log('V21.H Edge OK',loc,records.length+(manifest.pilots?.length||0)+(manifest.attacks?.length||0),'games, switch times, assets, leaderboards, 320–1280px')
 }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
