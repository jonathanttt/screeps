'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {chromium}=require('../../../../v14-parts/preview/node_modules/playwright-core')
const live=process.argv.includes('--live')
const root=path.resolve(__dirname,'../../../../pages-frontier/v21a')
const server=require('node:http').createServer((req,res)=>{
 const f=path.basename(new URL(req.url,'http://localhost').pathname)||'index.html'
 const file=path.join(root,f)
 if(!fs.existsSync(file)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.bin':'application/octet-stream'})[path.extname(file)])
 fs.createReadStream(file).pipe(res)
})
async function run(){
 if(!live)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const loc=live?'https://jonathanttt.github.io/screeps/v21a/':'http://127.0.0.1:'+server.address().port+'/'
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']})
 try{
 const p=await b.newPage({viewport:{width:1280,height:1060}}),errors=[]
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await p.goto(loc+'#race/downgrade/2/0/a')
 const ready=()=>p.waitForFunction(()=>document.body.getAttribute('aria-busy')==='false'&&document.querySelector('#clock')&&!document.querySelector('#error').textContent,null,{timeout:10000})
 await ready()
 assert.match(await p.locator('#why').textContent(),/降級復原/)
 if(!live)await p.screenshot({path:'scratch/site.png'})
 await p.click('#play');await p.waitForFunction(()=>Number(document.getElementById('slider').value)>10)
 await p.click('#play')
 await p.selectOption('#view','c')
 assert.match(await p.locator('#why').textContent(),/V18.C/)
 for(const id of live?['chasing','sprint']:await p.locator('#scene option').evaluateAll(list=>list.map(o=>o.value))){
    await p.selectOption('#scene',id);await ready()
    if(id==='chasing'){
      await p.click('a[href="#race/chasing/130/1/a"]');await ready()
      assert.match(await p.locator('#why').textContent(),/運輸車 5 格.*等 1 tick/)
      await p.click('#marks [data-jump="135"]')
      assert.match(await p.locator('#why').textContent(),/正在接近.*礦工 5 格.*等 0 tick/)
    }
    await p.locator('#marks button').last().click()
    assert(await p.evaluate(()=>$('slider').max===$('slider').value))
 }
 await p.click('[data-tab="tri"]');await ready()
 for(const i of live?[3]:[0,1,2,3,4,5]){
    await p.selectOption('#round',String(i));await ready()
    assert.equal(await p.locator('.side').count(),3)
    await p.click('#world');assert.notEqual(await p.locator('#zoom').inputValue(),'-1')
    await p.click('#world')
 }
 await p.click('[data-tab="search"]')
 assert.match(await p.locator('#winner').textContent(),/55,686/)
 assert.equal(await p.locator('#grid tbody tr').count(),9)
 await p.selectOption('#objective','upgrades')
 assert.match(await p.locator('#winner').textContent(),/51,305/)
 await p.setViewportSize({width:385,height:820})
 for(const v of ['search','tri','race']){
   await p.click('[data-tab="'+v+'"]')
   if(v!=='search')await ready()
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+v)
 }
 assert.deepEqual(errors,[])
 console.log('Browser passed',loc)
 }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
