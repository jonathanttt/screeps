'use strict'
const assert=require('node:assert/strict'),path=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const root=process.argv[2]
async function verify(){
  const b=await chromium.launch({channel:'msedge',args:['--disable-gpu']})
  const url=root.startsWith('https:')?root+'v22/industry/':pathToFileURL(path.resolve(root,'v22/industry/index.html')).href
  try{
    const p=await b.newPage(),errors=[]
    p.setDefaultTimeout(17000)
    p.on('pageerror',e=>errors.push(e.message))
    await p.goto(url)
    assert.deepEqual(errors,[])
    assert.equal(await p.locator('#map button').count(),25)
    assert.match(await p.innerText('#focus'),/GH2O/)
    assert.match(await p.innerText('#exp'),/1,800/)
    assert.match(await p.innerText('#med'),/T84/)
    assert.match(await p.innerText('#paths'),/81/)
    assert.match(await p.innerText('#choice'),/暫緩/)
    assert.match(await p.innerText('#exp'),/1,400/)
    assert.match(await p.innerText('#rates'),/4,000/)
    await p.selectOption('#workers','1')
    assert.match(await p.innerText('#rates'),/5,000/)
    await p.selectOption('#mode','sample')
    await p.selectOption('#infra','1')
    assert.match(await p.innerText('#choice'),/GH2O/)
    await p.selectOption('#mode','own')
    await p.fill('#raw','broken')
    assert.match(await p.innerText('#choice'),/暫緩/)
    await p.fill('#raw',JSON.stringify({quotesOnly:true,home:'E53N17',amount:300,shard:'shard3',tick:5,
      market:{credits:1000,energyPerCredit:1,GH:{price:1,fee:12,amount:300}}}))
    assert.match(await p.innerText('#choice'),/GH。/)
    assert.equal(await p.locator('#townEnd tr').count(),4)
    for(const mode of ['remote','pair','flex']){
      await p.selectOption('#townMode',mode)
      await p.locator('#townSeek').press('Home')
      assert.match(await p.innerText('#townClock'),/^T1 /)
      await p.locator('#townSeek').press('End')
      assert.match(await p.innerText('#townClock'),/^T4,000 /)
      if(mode==='remote')assert.match(await p.innerText('#townDetail'),/開城孵化 0/)
      else assert.doesNotMatch(await p.innerText('#townDetail'),/開城孵化 0/)
    }
    for(const width of [390,1200]){
      await p.setViewportSize({width,height:800})
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await p.locator('#map button').filter({hasText:'E53N16'}).click()
      assert.match(await p.innerText('#focus'),/25,240/)
    }
    assert.deepEqual(errors,[])
    console.log('Verified',url,'at 390 and 1200 px')
  }finally{await b.close()}
}
verify().catch(e=>{console.error(e);process.exitCode=1})
