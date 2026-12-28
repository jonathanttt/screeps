'use strict'
// From experiments/universal21a: node v22/pressure/micro/web/check.cjs ../../../pages-frontier
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_CORE || 'playwright-core')
const root=process.argv[2]
assert(root,'Supply a Pages worktree or a full public URL to the micro directory')
async function run(){
  let host,browser,server
  try{
    if(/^https?:/.test(root))host=root
    else{
      const dir=path.resolve(root,'v22','micro')
      server=http.createServer((req,res)=>{
        const name=req.url.split('?')[0].slice('/v22/micro/'.length)||'index.html'
        if(!/^[a-z][a-z0-9]*\.(?:html|css|js|json|bin)$/.test(name))return res.writeHead(404).end()
        const file=path.join(dir,name)
        if(!fs.existsSync(file))return res.writeHead(404).end()
        const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json'}
        res.setHeader('Content-Type',(types[path.extname(name)]||'application/octet-stream')+'; charset=utf-8')
        fs.createReadStream(file).pipe(res)
      })
      await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
      host='http://127.0.0.1:'+server.address().port+'/v22/micro/'
    }
    browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']})
    const page=await browser.newPage({viewport:{width:1360,height:960}})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(6000)
    await page.goto(host+'#MICRO/260/MICRO/3')
    await page.waitForSelector('#review:visible')
    assert.match(await page.innerText('#decision'),/主房的出口/)
    assert.equal(await page.inputValue('#unit'),'3')
    if(process.env.CHECK_SCREENSHOT)await page.screenshot({path:process.env.CHECK_SCREENSHOT})
    for(const width of [1360,768,320]){
      await page.setViewportSize({width,height:960})
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
      for(const mode of ['NORTH','BASE','HOME','MICRO']){
        await page.click('[data-mode="'+mode+'"]')
        assert.equal(await page.locator('#budget progress').count(),4)
        assert.equal(await page.inputValue('#time'),'260')
      }
      await page.click('button:text-is("T540 首波攻堅")')
      await page.click('[data-mode=HOME]')
      assert.match(await page.innerText('#state0'),/撤離/)
      assert.match(await page.innerText('#state1'),/雙塔/)
      await page.click('#next')
      assert.equal(await page.inputValue('#time'),'541')
      await page.click('#prev')
      await page.click('#play')
      await page.waitForFunction(()=>+document.getElementById('time').value>540)
      await page.click('#play')
      await page.click('[data-mode=MICRO]')
      await page.locator('#time').fill('260')
      const [id,,x,y]=await page.evaluate(()=>view('MICRO').creeps.find(c=>c[0]===19))
      const w=(await page.locator('#map1').boundingBox()).width
      await page.locator('#map1').click({position:{x:(x+.5)*w/50,y:(y+.5)*w/50}})
      assert.equal(await page.inputValue('#unit'),String(id))
      assert.match(await page.innerText('#decision'),/對手規則/)
      await page.selectOption('#filter','1')
      await page.click('#rows button[data-id="3"]')
      assert.equal(await page.inputValue('#unit'),'3')
    }
    await page.locator('#time').fill('900')
    assert.match(await page.innerText('#clock'),/900/)
    if(process.env.CHECK_GUARD){
      await page.goto(host+'?guard=Screen&vs=Restore#HOME/625/MICRO/')
      await page.waitForSelector('#guard:visible')
      assert.match(await page.innerText('#title0'),/Restore/)
      assert.match(await page.innerText('#title1'),/Screen/)
      assert.match(await page.innerText('#budget'),/累計補塔/)
      await page.selectOption('#right','Ready')
      await page.waitForFunction(()=>document.querySelector('#title1')?.textContent.includes('Ready'))
      assert.match(await page.innerText('#clock'),/625/)
      if(fs.existsSync(path.resolve(__dirname,'../../gate-results.json'))){
        await page.goto(host+'?trial=early&guard=Gate&vs=Alert#HOME/103/MICRO/15')
        await page.waitForFunction(()=>document.querySelector('#decision')?.textContent.includes('暫停出境'))
        assert.match(await page.innerText('#setup'),/T100.+T535/)
        await page.selectOption('#right','Range')
        await page.waitForFunction(()=>document.querySelector('#title1')?.textContent.includes('Range'))
        assert.match(await page.innerText('#clock'),/103/)
        assert.match(page.url(),/trial=early/)
        if(fs.existsSync(path.resolve(__dirname,'../../rally-results.json'))){
          await page.goto(host+'?trial=early&guard=Rally4&vs=Yield4#HOME/150/MICRO/')
          await page.waitForFunction(()=>document.querySelector('#title1')?.textContent.includes('Rally4'))
          assert.match(await page.innerText('#title0'),/Yield4/)
          assert.equal(await page.inputValue('#time'),'150')
          assert.deepEqual(await page.evaluate(()=>view('MICRO').towers.map(t=>t[3])),[250,250])
          if(fs.existsSync(path.resolve(__dirname,'../../dispatch-results.json'))){
            await page.goto(host+'?trial=early&guard=Grant&vs=Trace#HOME/150/MICRO/')
            await page.waitForFunction(()=>document.querySelector('#title1')?.textContent.includes('Grant'))
            assert.match(await page.innerText('#budget'),/派車判斷/)
            assert.match(await page.innerText('#budget'),/現金未滿 650/)
            if(fs.existsSync(path.resolve(__dirname,'../../blind-results.json'))){
              await page.goto(host+'?trial=sudden&guard=RallyShield&vs=Relay#HOME/530/MICRO/')
              await page.waitForFunction(()=>document.querySelector('#title1')?.textContent.includes('RallyShield'))
              assert.match(await page.innerText('#setup'),/北線沒有預警，T531/)
              await page.selectOption('#right','Shield')
              await page.waitForFunction(()=>document.querySelector('#title1')?.textContent.startsWith('Shield'))
              assert.match(page.url(),/trial=sudden/)
              assert.equal(await page.inputValue('#time'),'530')
            }
          }
        }
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320)
    }
    assert.deepEqual(errors,[])
    console.log('900 ticks × 2, 4 views, selection, playback and mobile layout OK')
  }finally{
    if(browser)await browser.close()
    if(server)server.close()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
