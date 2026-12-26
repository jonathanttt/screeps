'use strict'
const path=require('node:path'),fs=require('node:fs'),http=require('node:http'),assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'../../../../v14-parts/preview/node_modules/playwright-core')
const mode=process.argv[2]
assert(['--fixture','--final','--preview'].includes(mode))
const site=path.resolve(__dirname,mode==='--final'?'../../../../pages-frontier':'scratch/'+mode.slice(2)+'/screeps')
const dir=path.join(site,'v21o')
const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')))
assert.equal(m.fixture,mode==='--fixture')
if(mode==='--final')assert.equal(m.matches.length,10)
const server=http.createServer((req,res)=>{
 let route=new URL(req.url,'http://localhost').pathname
 if(route.endsWith('/'))route+='index.html'
 const file=path.resolve(site,route.slice('/screeps/'.length))
 if(!route.startsWith('/screeps/')||!file.startsWith(site+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}
 const ext=path.extname(file).slice(1)
 res.setHeader('Content-Type',({html:'text/html; charset=utf-8',css:'text/css',js:'application/javascript',json:'application/json',csv:'text/csv'})[ext]||'application/octet-stream')
 fs.createReadStream(file).pipe(res)
})
;(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
 const origin='http://127.0.0.1:'+server.address().port+'/screeps/'
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']})
 try{
  const p=await browser.newPage({viewport:{width:1360,height:960}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.stack||e.message))
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  p.setDefaultTimeout(30000)
  await p.goto(origin+'v21o/#results')
  await p.waitForSelector('#board [data-seed]')
  assert.equal(await p.locator('#board [data-seed]').count(),m.matches.length)
  assert.equal(await p.locator('#pressureTable [data-seed]').count(),m.matches.length)
  assert.equal(await p.locator('#accountsTable tbody tr').count(),14)
  assert.equal(await p.locator('#pipeline tbody tr').count(),m.matches.length)
  assert.equal(await p.locator('#capitalTable tbody tr').count(),m.matches.length)
  assert.equal(await p.locator('#pairs tbody tr').count(),m.matches.length)
  for(const r of m.matches){
   await p.click('#board [data-seed="'+r.seed+'"]')
   await p.waitForFunction(seed=>location.hash==='#'+seed+'/20000/-1'&&!document.querySelector('#field').hasAttribute('aria-busy'),r.seed)
   const totals=await p.locator('#live tbody tr td:nth-child(3)').allTextContents()
   assert.deepEqual(totals.map(t=>Number(t.replaceAll(',',''))),[r.candidate,r.v10,r.third])
   assert(!(await p.innerText('main')).match(/NaN|undefined|Infinity/))
   assert.equal(await p.locator('#zoom option').count(),10)
   assert.equal(await p.getAttribute('#previous','href'),'../v21n/#'+r.seed+'/20000/-1')
   assert.equal(r.baseScore,r.baseCurve.at(-1))
   assert.equal(r.scoreDelta,r.candidate-r.baseScore)
   assert.equal(r.baseCurve.length,401)
   if(r.firstStop){
    await p.click('#decisions .stop')
    assert.equal(+await p.inputValue('#time')*50,r.firstStop)
    assert.match(await p.innerText('#decision'),/遲未回款|回款偏低/)
   }
   if(r.firstShift){
    await p.click('#decisions .shift')
    assert.equal(+await p.inputValue('#time')*50,r.firstShift)
    assert.match(await p.innerText('#decision'),/→/)
   }
  }
  await p.click('#phase [data-t="20000"]')
  const id=m.matches[0].seed
  await p.selectOption('#seed',String(id))
  await p.waitForFunction(id=>location.hash==='#'+id+'/20000/-1',id)
  await p.click('#phase [data-t="10000"]')
  assert.equal(await p.getAttribute('#previous','href'),'../v21n/#'+id+'/10000/-1')
  await p.evaluate(()=>scrollTo(0,0))
  if(mode==='--final'){
   await p.goto(origin+'v21o/#repeat')
   await p.waitForSelector('#repeat[open]')
   assert.equal(await p.locator('#repeat tbody tr').count(),10)
   await p.click('#repeat a')
   await p.waitForFunction(()=>location.hash.endsWith('/9000/-1')&&document.querySelector('#time').value==='180')
   await p.evaluate(()=>scrollTo(0,0))
  }
  for(const width of [320,768,1360]){
   await p.setViewportSize({width,height:960})
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,'overflow at '+width)
   await p.evaluate(()=>scrollTo(0,0))
   await p.screenshot({path:path.resolve(__dirname,'scratch','pages-'+width+'.png')})
  }
  await p.fill('#note','T20000 note')
  await p.click('#world')
  assert.equal(await p.inputValue('#zoom'),'4')
  await p.click('#world')
  assert.equal(await p.inputValue('#zoom'),'-1')
  for(let j=0;j<=8;j++)await p.selectOption('#zoom',String(j))
  for(const metric of ['score','spawn','home','liquid','military','upgrades','returned','remoteHarvest'])await p.selectOption('#metric',metric)
  await p.click('#stops [data-t="1"]')
  await p.click('#play')
  await p.waitForFunction(()=>Number(document.querySelector('#time').value)>1)
  await p.click('#play')
  assert.equal(await p.innerText('#play'),'播放')
  await p.click('#phase [data-t="10000"]')
  assert.equal(await p.inputValue('#time'),'200')
  if(await p.locator('#orders button').count())await p.locator('#orders button').first().click()
  if(await p.locator('#offers button').count())await p.locator('#offers button').first().click()
  const link=p.url()
  await p.reload()
  await p.waitForSelector('#stops button')
  assert.equal(p.url(),link)
  assert.equal(await p.inputValue('#note'),'T20000 note')
  await p.click('#centerList button:first-child')
  await p.waitForFunction(id=>location.hash==='#'+id+'/10000/4',id)
  await p.click('#pipeline [data-jump]')
  await p.waitForFunction(()=>document.querySelector('#zoom').value==='-1')
  if(mode!=='--preview'){
   await p.goto(origin+'research/')
   assert.equal(await p.locator('a[href="../v21o/"]').count()>=2,true)
   await p.fill('#q','V21.O')
   assert.equal(await p.locator('tbody tr:visible').count(),2)
   await p.fill('#q','V21.N 自主擴張')
   assert.equal(await p.locator('tbody tr:visible').count()>=1,true)
   await p.fill('#q','V21.M')
   assert.equal(await p.locator('tbody tr:visible').count(),1)
   await p.goto(origin);assert.equal(await p.locator('a[href="v21o/"]').count(),1)
  }
  assert.deepEqual(errors,[])
  console.log('OK',m.matches.length,'replays, all 9 rooms, end scores, seek, play, notes, deep links paired trajectories, stops, redirects and responsive widths')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
