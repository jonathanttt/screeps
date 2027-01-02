'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
async function run(site){
  const local=!site.startsWith('https://'),host=local?'https://local.test/':site
  const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']})
  try{
    const p=await b.newPage({viewport:{width:1220,height:960}}),errors=[]
    p.setDefaultTimeout(16000)
    p.on('pageerror',e=>errors.push(e.message))
    if(local)await p.route(host+'**',async r=>{
      const u=new URL(r.request().url())
      if(!/^\/v22\/(?:open|four)\/[a-z0-9.-]+$/.test(u.pathname))return r.fulfill({status:404})
      const file=path.resolve(site,u.pathname.slice(1))
      const contentType={'.html':'text/html;charset=utf-8','.js':'text/javascript','.bin':'application/octet-stream'}[path.extname(file)]
      return r.fulfill({body:fs.readFileSync(file),contentType})
    })
    await p.goto(host+'v22/open/index.html?test=calibration')
    const entries=require('./observer.json')
    for(const width of [1220,360]){
      await p.setViewportSize({width,height:860})
      assert.equal(await p.locator('#cards button').count(),entries.length)
      for(const [i,row] of entries.entries()){
        await p.locator('#cards button').nth(i).click()
        await p.waitForFunction(i=>current===i&&tri&&$('hint').textContent==='',i)
        await p.locator('#windows button').last().click()
        assert.deepEqual(await p.evaluate(()=>[frame.tick,frame.stats,document.documentElement.scrollWidth<=innerWidth,
          $('world').getContext('2d').getImageData(100,100,1,1).data[3],
          /NaN|undefined|null/.test(document.body.innerText),$('note').textContent.includes('作廢')]),
          [row.through,row.end,true,255,false,!row.valid])
        if(row.refusals?.length){
          await p.locator('#denied button').click()
          assert.equal(await p.evaluate(()=>frame.tick),Math.ceil(Math.min(...row.refusals.map(a=>a.first))/50)*50)
          await p.selectOption('#zoom','-1')
        }
        await p.selectOption('#metric','remote')
        assert.equal(await p.locator('#trend polyline').count(),2)
        await p.locator('#world').click()
        assert.notEqual(await p.inputValue('#zoom'),'-1')
        await p.locator('#windows button').first().click()
        assert.equal(await p.evaluate(()=>frame.tick),2000)
        await p.locator('#toggle').click()
        await p.waitForFunction(()=>frame.tick>2000)
        await p.locator('#toggle').click()
      }
      console.log(width,entries.length,'replays')
      if(!local)break
    }
    assert.deepEqual(errors,[])
  }catch(e){throw e}finally{await b.close()}
}
run(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1})
