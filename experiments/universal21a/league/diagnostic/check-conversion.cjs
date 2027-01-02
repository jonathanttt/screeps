'use strict'
const assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
async function check(url){
  const b=await chromium.launch({channel:'msedge',args:['--disable-gpu']})
  try{
    const p=await b.newPage()
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(12000)
    await p.goto(url)
    for(const width of [390,1200]){
      await p.setViewportSize({width,height:844})
      await p.selectOption('#seat','0')
      await p.selectOption('#checkpoint','1')
      assert.match(await p.innerText('#note'),/484/)
      assert.equal(await p.locator('#map .dry').count(),5)
      for(const i of ['0','1']){
        await p.selectOption('#seat',i)
        const n=await p.locator('#checkpoint option').count()
        assert.equal(n,require('./conversion-results.json')[+i].checkpoints.length)
        for(let k=0;k<n;k++){
          await p.selectOption('#checkpoint',String(k))
          assert.equal(await p.locator('#map span').count(),49)
          assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
        }
        await p.locator('#seek').press('Home')
        assert.match(await p.innerText('#stamp'),/T1 – 500/)
        await p.locator('#seek').press('End')
        assert.equal(await p.locator('.bar').count(),8)
        assert(!/NaN|undefined/.test(await p.innerText('body')))
      }
    }
    assert.deepEqual(errors,[])
    console.log('Verified conversion checkpoints, periods and widths at '+url)
  }finally{await b.close()}
}
check(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1})
