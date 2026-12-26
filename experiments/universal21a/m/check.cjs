'use strict'
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url')
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'../../../../v14-parts/preview/node_modules/playwright-core')
;(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']})
 try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  for(const name of (process.argv.length>2?process.argv.slice(2):['expansion','west','index'])){
   await page.goto(pathToFileURL(path.join(__dirname,'report',name+'.html')).href)
   for(const width of [320,768,1250]){
    await page.setViewportSize({width,height:880})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,name+' overflow '+width)
    if(width===1250)await page.screenshot({path:path.join(__dirname,'scratch',name+'.png')})
   }
   if(name==='index'){
    assert.equal(await page.locator('#seed option').count(),20)
    for(let j=0;j<20;j++){
     await page.selectOption('#seed',String(j))
     for(const n of [6000,10000,15000,20000]){
      await page.click('[data-time="'+n+'"]')
      assert.equal(await page.getAttribute('[data-time="'+n+'"]','aria-pressed'),'true')
     }
    }
    for(const i of [1,2,0]){
     await page.click('[data-filter="'+i+'"]')
     assert.equal(await page.locator('[data-case]').count(),i?10:20)
     await page.locator('[data-case]').first().click()
    }
    await page.fill('#notes','換位測試')
    await page.selectOption('#seed','1')
    await page.selectOption('#seed','0')
    assert.equal(await page.inputValue('#notes'),'換位測試')
   }else{
    if(name==='expansion'){
     for(const p of [0,100]){
      await page.locator('#chance').evaluate((el,p)=>{el.value=p;el.dispatchEvent(new Event('input'))},p)
      assert((await page.innerText('#threshold')).includes(p?'先派護衛預期':'讓車先走預期'))
     }
    }
    for(const scenario of ['renew','defend']){
     await page.click('[data-case="'+scenario+'"]')
     if(name==='west')for(const value of ['1400','3500','99999','2616'])await page.selectOption('#budget',value)
     const modes=await page.locator('[data-mode]').evaluateAll(els=>els.map(el=>el.dataset.mode))
     assert.equal(modes.length,name==='west'?10:7)
     for(const m of modes){
      await page.click('[data-mode="'+m+'"]')
      assert.equal(await page.getAttribute('[data-mode="'+m+'"]','aria-pressed'),'true')
      assert(!/NaN|undefined/.test(await page.innerText('body')))
     }
    }
   }
   assert.deepEqual(errors,[])
   console.log(name,'ok')
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
