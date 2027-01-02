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
      assert.equal(await p.locator('#terrain span').count(),49)
      assert.equal(await p.locator('#gateRows tr').count(),6)
      assert.match(await p.innerText('#stuck'),/215/)
      if(require('node:fs').existsSync(require('node:path').join(__dirname,'gate-long.json'))){
        assert.equal(await p.locator('#gateLongRows tr').count(),6)
        assert.equal(await p.locator('#gateLongRows tr.active').count(),2)
      }
      assert.equal(await p.locator('#gateRows tr.active td:first-child').innerText(),'Clear')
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
        const account=require('./convert-account.json')
        const groups=account.runs.filter(g=>g.index===require('./conversion-results.json')[+i].index)
        assert.equal(await p.locator('#period option').count(),groups.length)
        for(const g of groups){
          await p.selectOption('#period',String(account.runs.indexOf(g)))
          assert.equal(await p.locator('#runs tr').count(),g.rows.length)
          for(const [k,x] of g.rows.entries()){
            await p.selectOption('#strategy',String(k))
            assert.equal(await p.innerText('#ledger div:last-child p:last-child em'),'+'+x.upgrades.toLocaleString('en-US'))
            assert.equal(await p.locator('#runs tr.active').count(),1)
            const traffic=g.traffic?.[x.arm]
            if(traffic)assert((await p.innerText('#turns')).includes(traffic.bounces.toLocaleString('en-US')+' 次同車'))
          }
        }
        for(let k=0;k<8;k++){
          await p.selectOption('#home',String(k))
          assert.equal(await p.locator('#comparisons tr').count(),4)
          assert.equal(await p.locator('#comparisons tr.active td:first-child').innerText(),'Long')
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
