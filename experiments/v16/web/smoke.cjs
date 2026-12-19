'use strict'
// Local QA. Static routes resolve only within the supplied Pages checkout.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
async function check(root,chromium,{all=false,screens,fixtures}={}){
  const base='https://screeps.local/screeps/'
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu','--no-first-run']})
  const page=await browser.newPage({viewport:{width:1440,height:1020}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()])})
  try{
    await page.route('**/*',route=>{
      const u=route.request().url()
      if(!u.startsWith(base))return route.abort()
      const key=new URL(u).pathname.slice(9)
      if(fixtures?.has(key))return route.fulfill({body:fixtures.get(key),contentType:'application/octet-stream'})
      let f=path.resolve(root,key)
      if(!f.startsWith(root+path.sep)||!fs.existsSync(f))return route.fulfill({status:404,body:''})
      if(fs.statSync(f).isDirectory())f=path.join(f,'index.html')
      return route.fulfill({path:f})
    })
    const wait=async id=>{
      await page.waitForFunction(id=>document.querySelector('#note').textContent.includes('失敗')||
        (!document.querySelector('#viewer').inert&&(!id||location.hash.startsWith('#'+id+'/'))),id)
      assert.equal(await page.innerText('#note'),'')
      assert.equal(await page.locator('#maps canvas').count(),2)
      assert(await page.evaluate(()=>[...document.querySelectorAll('canvas')].every(c=>{
        const data=c.getContext('2d').getImageData(0,0,c.width,c.height)
        return new Set(new Uint32Array(data.data.buffer)).size>10
      })))
    }
    const width=async w=>{
      await page.setViewportSize({width:w,height:980})
      await page.evaluate(()=>window.scrollTo(0,0))
      await page.waitForTimeout(100)
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
      assert(overflow<=1,'horizontal overflow '+overflow+' at '+w)
      if(screens)await page.screenshot({path:path.join(screens,'v16-'+w+'.png')})
    }
    await page.goto(base+'v16/')
    await wait()
    const ids=await page.locator('#seed option').evaluateAll(opts=>opts.map(o=>o.value))
    assert.equal(await page.locator('#scores tbody tr').count(),ids.length*2)
    assert.equal(await page.locator('#rank tbody tr').count(),4)
    for(const w of [1440,390,320,768])await width(w)
    await page.click('#missed')
    assert.equal(await page.inputValue('#filter'),'any')
    await page.selectOption('#filter','all')
    await page.selectOption('#order','deficit')
    await page.locator('#scores button').first().click()
    await wait()
    await page.click('[data-side="1"]')
    await page.selectOption('#view','10')
    await page.selectOption('#layer','heat')
    await page.locator('.map').first().click()
    assert.equal(await page.inputValue('#view'),'0')
    await page.selectOption('#metric','pile')
    await page.selectOption('#window','first10k')
    await page.click('#finish')
    const t=await page.inputValue('#slider')
    await page.click('#prev');assert.notEqual(t,await page.inputValue('#slider'))
    await page.click('#next');assert.equal(t,await page.inputValue('#slider'))
    await page.selectOption('#event',{index:1})
    await page.click('#play');await page.waitForTimeout(160);await page.click('#play')
    for(const id of all?ids:[ids.at(-1)]){
      await page.selectOption('#seed',id)
      await wait(id)
      await page.click('[data-t="20000"]')
      assert.equal(await page.inputValue('#slider'),'20000')
    }
    await page.goto(base+'v16/#'+ids[0]+'/0/12000')
    await wait(ids[0])
    assert.equal(await page.inputValue('#slider'),'12000')
    if(ids.includes('475631')){
      await page.click('#detour a')
      await wait('475631')
      await page.waitForFunction(()=>document.querySelector('#view').value==='14')
      const info=page.locator('#maps .pickup').first()
      assert.match(await info.innerText(),/8,474.*7, 41.*14 步/)
      assert.equal(await page.inputValue('#slider'),'25000')
      await width(320)
      if(screens)await page.locator('#maps .card').first().screenshot({path:path.join(screens,'pickup.png')})
      await page.selectOption('#layer','heat')
      assert(!await info.isVisible())
      await page.selectOption('#layer','all')
      assert(await info.isVisible())
      await page.reload();await wait('475631')
      assert.match(await info.innerText(),/14 步/)
    }
    assert.deepEqual(errors,[])
    console.log('Replay controls passed for',ids.length,'seed(s),',all?'all maps':'sampled maps')
  }finally{await browser.close()}
}
if(require.main===module){
  const [dir,moduleDir,...flags]=process.argv.slice(2)
  const {chromium}=require(moduleDir?path.resolve(moduleDir):'playwright-core')
  check(path.resolve(dir),chromium,{all:flags.includes('--all')}).catch(e=>{console.error(e);process.exitCode=1})
}
module.exports={check}
