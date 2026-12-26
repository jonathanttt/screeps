'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {chromium}=require('../../../../v14-parts/preview/node_modules/playwright-core')
const live=process.argv.includes('--live')
const root=path.resolve(__dirname,process.argv.includes('--preview')?'scratch/preview':'../../../../pages-frontier/v21d')
const server=require('node:http').createServer((req,res)=>{
 const f=path.basename(new URL(req.url,'http://localhost').pathname)||'index.html'
 const file=path.join(root,f)
 if(!fs.existsSync(file)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.bin':'application/octet-stream'})[path.extname(file)])
 fs.createReadStream(file).pipe(res)
})
async function run(){
 if(!live)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const loc=live?'https://jonathanttt.github.io/screeps/v21d/':'http://127.0.0.1:'+server.address().port+'/'
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']})
 try{
 const p=await b.newPage({viewport:{width:1280,height:1060}}),errors=[]
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 const ready=()=>p.waitForFunction(()=>document.body.getAttribute('aria-busy')==='false'&&document.querySelector('#clock').textContent&&!document.querySelector('#error').textContent,null,{timeout:15000})
 await p.goto(loc+'#C/717435/0/4050/4')
 await ready()
 assert.equal(await p.inputValue('#zoom'),'4')
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')))
 for(const v of new Set(manifest.rounds.map(r=>r.variant))){
   await p.click('#groups [data-v="'+v+'"]');await ready()
   assert(p.url().includes('#'+v+'/'))
   for(const match of manifest.rounds.filter(r=>r.variant===v)){
    if(await p.inputValue('#seed')!==String(match.seed)){await p.selectOption('#seed',String(match.seed));await ready()}
    if(await p.inputValue('#round')!==String(match.i)){await p.selectOption('#round',String(match.i));await ready()}
    assert(p.url().includes('#'+v+'/'+match.seed+'/'+match.i+'/'),p.url())
    assert.equal(+await p.locator('#slider').getAttribute('max'),match.n)
    for(const key of ['#flow','#original','#diff'])assert((await p.locator(key).textContent()).trim().length)
    assert((await p.locator('#ranking').textContent()).includes('V10'))
   }
 }
 if(manifest.rounds.length===30){
   assert.equal(await p.locator('#routeRows tbody tr').count(),10)
   assert.equal(await p.locator('#gScores tbody tr').count(),3)
   await p.selectOption('#scope','all')
   assert((await p.locator('#gap').textContent()).includes('9 組'))
   assert((await p.locator('#diff').textContent()).includes('平均升級工數'))
   await p.click('#compare button')
   await ready()
   assert(p.url().includes('#C/'))
 }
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
   await p.goto(loc+'../research/?test=v21d')
   assert((await p.locator('tbody a[href*="v21d/"]').count())>=2)
   await p.goto(loc+'../?test=v21d')
   assert(await p.locator('a[href*="v21d/"]').count())
 }
 assert.deepEqual(errors,[])
 console.log('Verified',loc)
 }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{if(!live)server.close()})
