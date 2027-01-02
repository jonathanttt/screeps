'use strict'
// node league/four/site/check.cjs ../../../pages-frontier
// Synthetic completed and partial maps run only in this browser, never on disk.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const {example}=require('./result.test.cjs')
async function check(){
  const dir=path.resolve(process.argv[2],'v22','four')
  const data=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')))
  assert(!data.maps.some(m=>m.seed===require('../draw.json').smoke))
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']})
  try{
    const p=await browser.newPage({viewport:{width:1440,height:1100}})
    p.setDefaultTimeout(8000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    const host='http://localhost/v22/four/'
    let overrides
    await p.route('**/*',async route=>{
      const name=new URL(route.request().url()).pathname.split('/').at(-1)||'index.html'
      if(!/^[\w-]+\.(?:js|html|css|json|bin)$/.test(name))return route.abort()
      const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json'}
      await route.fulfill({status:200,contentType:(types[path.extname(name)]||'application/octet-stream')+'; charset=utf-8',
        body:overrides?.[name]||fs.readFileSync(path.join(dir,name))})
    })
    await p.goto(host)
    await p.waitForSelector('#progress strong')
    assert.equal(await p.locator('#summary tbody tr').count(),data.maps.length)
    const live=data.maps.find(m=>m.file)
    if(live){
      await p.waitForSelector('#viewer:visible')
      assert.equal(await p.locator('#ledger tbody tr').count(),4)
    }else if(data.maps.length){
      await p.waitForSelector('#preview:visible')
      assert.equal(await p.locator('#allocation tbody tr').count(),4)
      await p.click('#legs [data-leg="3"]')
      assert.match(await p.innerText('#previewTitle'),/第 4 局/)
      for(const width of [1440,768,320]){
        await p.setViewportSize({width,height:900})
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
        await p.click('#previewMap')
        assert.notEqual(await p.inputValue('#zoom'),'-1')
        await p.click('#previewMap')
        assert.equal(await p.inputValue('#zoom'),'-1')
      }
    }
    for(const map of data.maps.filter(m=>['press','cut','advance','relay','repeat','long','greed','clear'].includes(m.group))){
      const key=map.group+'-'+map.seed
      await p.goto(host+'?trial='+key+'#'+key+'/1/2500/-1/3')
      await p.waitForSelector('#atlas:visible')
      assert.match(await p.innerText('#atlas'),/專派襲擾支出.*運力優先訂單/)
      assert.equal(await p.inputValue('#seed'),key)
      assert.equal(await p.locator('#focus option:checked').innerText(),map.versions[3])
      assert.equal(await p.innerText('#clock'),'T2,500 / '+map.ticks.toLocaleString('en-US'))
      if(map.ticks===20000)assert.match(await p.innerText('#atlas'),/外礦交回.*預約動作.*累計淨收入/)
    }
    for(const map of data.maps.filter(m=>['reach','launch','stride'].includes(m.group))){
      assert.equal(map.ticks,4000)
      const key=map.group+'-'+map.seed
      await p.goto(host+'?trial='+key+'#'+key+'/2/1000/-1/3')
      await p.waitForSelector('#atlas:visible')
      assert.match(await p.innerText('#atlas'),/提早孵化.*卸貨/)
      assert.equal(await p.inputValue('#seed'),key)
      assert.equal(await p.locator('#focus option:checked').innerText(),map.versions[3])
      assert.equal(await p.innerText('#clock'),'T1,000 / 4,000')
    }
    const growth=data.maps.find(m=>m.group==='growth'&&m.file)
    if(growth){
      await p.goto(host+'?growth=1#'+growth.seed+'/0/5000/-1/0')
      await p.waitForSelector('#capital:visible')
      assert.match(await p.innerText('#capital'),/Extension.*Spawn/)
    }
    overrides=example()
    const fixture=JSON.parse(overrides['manifest.json'])
    fixture.maps[0].hits=[null,null,null,[[[275,'W4N4','W4N3',93],[412,'W4N4','W4N3',null]],[],[],[]]]
    overrides['manifest.json']=JSON.stringify(fixture)
    await p.goto(host+'?test=1#123456/2/100/4/3')
    await p.waitForSelector('#viewer:visible')
    assert.equal(await p.inputValue('#time'),'2')
    assert.equal(await p.inputValue('#zoom'),'4')
    assert.equal(await p.inputValue('#focus'),'3')
    assert.equal(await p.locator('#results tbody tr').count(),4)
    assert.equal(await p.locator('#live tbody tr').count(),4)
    for(const width of [1440,768,320]){
      await p.setViewportSize({width,height:900})
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
      await p.click('#world')
      assert.equal(await p.inputValue('#zoom'),'-1')
      const el=p.locator('#world')
      await el.scrollIntoViewIfNeeded()
      const box=await el.boundingBox()
      await el.click({position:{x:box.width*0.9,y:box.height*0.9}})
      assert.equal(await p.inputValue('#zoom'),'15')
      await p.click('#live [data-watch="1"]')
      assert.equal(await p.inputValue('#focus'),'1')
      await p.click('#seats [data-leg="3"]')
      assert.match(await p.innerText('#legTitle'),/第 4 局/)
      await p.click('#jumps button:first-child')
      await p.click('#play')
      await p.waitForFunction(()=>+document.getElementById('time').value>0)
      await p.click('#jumps button:last-child')
      assert.equal(await p.innerText('#play'),'播放')
      await p.selectOption('#metric','losses')
    }
    await p.click('#live [data-watch="0"]')
    await p.click('#beforeHit')
    assert.equal(await p.inputValue('#zoom'),'0')
    assert.equal(await p.inputValue('#time'),'5')
    await p.click('#afterHit')
    assert.equal(await p.inputValue('#time'),'8')
    await p.selectOption('#incident','1')
    assert(await p.isDisabled('#afterHit'))
    assert.equal(await p.locator('#starts button').count(),16)
    await p.click('#starts [data-leg="2"][data-player="2"]')
    assert.equal(await p.inputValue('#zoom'),'0')
    assert.equal(await p.inputValue('#focus'),'2')
    assert.match(await p.innerText('#legTitle'),/第 3 局/)
    await p.click('[data-seed="123457"]')
    await p.waitForSelector('#viewer:visible')
    assert.equal(await p.locator('#results tbody tr').count(),0)
    assert.equal(await p.locator('#legs button:disabled').count(),2)
    await p.click('#jumps button:last-child')
    assert.match(await p.innerText('#diff'),/不足兩局/)
    assert.deepEqual(errors,[])
    console.log('Four-way viewer OK. Recorded maps tested:',!!live)
  }finally{await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1})
