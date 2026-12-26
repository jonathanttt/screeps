'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {chromium}=require('../../../../v14-parts/preview/node_modules/playwright-core')
const live=process.argv.includes('--live')
const root=path.resolve(__dirname,process.argv.includes('--preview')?'scratch/preview':'../../../../pages-frontier/v21e')
const server=require('node:http').createServer((req,res)=>{
 const f=path.basename(new URL(req.url,'http://localhost').pathname)||'index.html'
 const file=path.join(root,f)
 if(!fs.existsSync(file)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.bin':'application/octet-stream'})[path.extname(file)])
 fs.createReadStream(file).pipe(res)
})
async function run(){
 if(!live)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const loc=live?'https://jonathanttt.github.io/screeps/v21e/':'http://127.0.0.1:'+server.address().port+'/'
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
 const records=manifest.rounds.concat(manifest.patrol||[])
 const full=!process.argv.includes('--preview')
 if(full){
   assert.equal(manifest.rounds.length,18)
   assert.equal(manifest.patrol.length,9)
 }
 const first=records.find(r=>r.variant==='E'&&r.seed===717435&&r.i===0)||records[0]
 const url=(r,t=4050)=>loc+'#'+[r.variant,r.seed,r.i,t,4].join('/')
 await p.goto(url(first))
 await ready()
 assert.equal(await p.inputValue('#zoom'),'4')
 const lastShot=()=>p.locator('#marks button').last().click()
 const data=async id=>p.locator('#'+id+' tbody tr').evaluateAll(rows=>rows.map(tr=>[...tr.cells].map(c=>c.textContent)))
 for(const v of new Set(records.map(r=>r.variant))){
   await p.click(':is(#groups,#experiments) [data-v="'+v+'"]');await ready()
   assert(p.url().includes('#'+v+'/'))
   for(const match of records.filter(r=>r.variant===v)){
     if(await p.inputValue('#seed')!==String(match.seed)){await p.selectOption('#seed',String(match.seed));await ready()}
     if(await p.inputValue('#round')!==String(match.i)){await p.selectOption('#round',String(match.i));await ready()}
     await lastShot()
     assert.equal(p.url(),url(match,match.n))
     assert.equal(+await p.locator('#slider').getAttribute('max'),match.n)
     for(const key of ['#flow','#spending','#work','#ranking'])assert((await p.locator(key).textContent()).trim().length,key)
     const report=await data('spending'),work=await data('work')
     for(const [j,name] of ['V21.A','V10','V18.C'].entries()){
       const i=match.players.findIndex(q=>q.version===name)
       const s=match.cost[i],cap=s.spawn+s.upgrade+s.build+s.repair+s.tower
       const expected=[s.upgrade,s.homeCars,s.remoteCars,s.upgraderSpawn,s.spawn-s.cars-s.upgraderSpawn,s.build+s.repair+s.tower,cap]
       assert.deepEqual(report[j].slice(1,8).map(x=>Number(x.replaceAll(',',''))),expected)
       const expectedAvg=(s.usedWork/match.n).toLocaleString('en-US',{maximumFractionDigits:1})
       assert.equal(work[j][2],expectedAvg)
       assert.equal(work[j][6],match.players[i].stats.upgrades.toLocaleString('en-US'))
       assert.equal(work[j][7],(match.players[i].stats.upgrades-s.usedWork).toLocaleString('en-US'))
     }
     assert.equal(await p.locator('#threat').isVisible(),!!match.patrolData)
   }
 }
 if(records.length===27){
   assert.equal(await p.locator('#patrolCases tbody tr').count(),12)
   assert.equal(await p.locator('#patrolTotals tbody tr').count(),3)
   assert.equal(await p.locator('#gap tbody tr').count(),10)
   assert.equal(await p.locator('#splits tbody tr').count(),4)
   await p.uncheck('#overlay')
   await p.check('#overlay')
   assert.equal(await p.locator('#peer tbody tr').count(),1)
   await p.selectOption('#scope','original')
   assert.equal(await p.locator('#gap tbody tr').count(),4)
   await p.selectOption('#scope','all')
   await p.click('#compare button')
   await ready()
   assert(p.url().includes('#E/'))
   await p.click('#compare button')
   await ready()
   assert(p.url().includes('#D/'))
   const match=records.find(m=>p.url().includes('#D/'+m.seed+'/'+m.i+'/')&&m.variant==='D')
   const peer=manifest.rounds.find(r=>r.variant==='E'&&r.i===match.i&&r.seed===match.seed)
   const pIndex=match.players.findIndex(player=>player.version==='V21.A')
   const expected=match.splits.find(s=>s.tick===6000).scores[pIndex].upgrades-peer.splits.find(s=>s.tick===6000).scores[pIndex].upgrades
   assert.equal(Number((await data('peer'))[0][1].replaceAll(',','')),expected)
   await p.selectOption('#period','3000')
   const spent=match.splits.find(s=>s.tick===6000).cost[pIndex].homeCars-match.splits.find(s=>s.tick===3000).cost[pIndex].homeCars
   assert.equal(Number((await data('spending'))[0][2].replaceAll(',','')),spent)
 }
 await p.selectOption('#period','500')
 assert((await p.locator('#interval').textContent()).includes('500 tick'))
 await p.selectOption('#metric','used')
 await p.selectOption('#metric','cost.homeCars')
 await p.click('#world');assert.equal(await p.inputValue('#zoom'),'-1')
 await p.click('#world');assert.equal(await p.inputValue('#zoom'),'4')
 await p.selectOption('#metric','remoteHarvest')
 const t=await p.inputValue('#slider')
 await p.click('#play')
 await p.waitForFunction(t=>document.getElementById('slider').value!==t,t)
 await p.click('#play')
 for(const width of [360,412,768]){
   await p.setViewportSize({width,height:840})
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile overflow '+width)
 }
 if(live){
   await p.goto(loc+'../research/?test=v21e')
   assert((await p.locator('tbody a[href*="v21e/"]').count())>=2)
   await p.goto(loc+'../?test=v21e')
   assert(await p.locator('a[href*="v21e/"]').count())
 }
 assert.deepEqual(errors,[])
 console.log('Verified',loc)
 }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{if(!live)server.close()})
