'use strict'
// node v22/pages-check.cjs <pages worktree> or node v22/pages-check.cjs https://.../screeps/
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const {chromium} = require(process.env.PLAYWRIGHT_CORE || 'playwright-core')
const dir = process.argv[2]
assert(dir,'Missing Pages worktree or URL')
const types = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json'}
async function main(){
  let server,site
  if (/^https?:/.test(dir)) site = new URL('v22/',dir).href
  else {
    server = http.createServer((req,res) => {
      const route = req.url.split('?')[0]
      const name = route==='/v22/' ? 'index.html' : route.slice(5)
      if (!route.startsWith('/v22/') || !/^[\w.-]+$/.test(name) || name.startsWith('.')) return res.writeHead(404).end()
      const file = path.resolve(dir,'v22',name)
      if (!fs.existsSync(file)) return res.writeHead(404).end()
      res.setHeader('content-type',(types[path.extname(name)]||'application/octet-stream')+'; charset=utf-8')
      fs.createReadStream(file).pipe(res)
    })
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
    site='http://127.0.0.1:'+server.address().port+'/v22/'
  }
  let browser
  try {
    const data=await (await fetch(site+'manifest.json')).json()
    browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']})
    const page=await browser.newPage({viewport:{width:1360,height:900}})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(site)
    await page.waitForSelector('#matches tbody')
    assert.equal(await page.locator('#matches tbody tr').count(),10)
    assert.equal(await page.locator('#matches button').count(),data.matches.length)
    if (!data.matches.length) return
    await page.waitForSelector('#replay:visible')
    for(const width of [1360,768,320]){
      await page.setViewportSize({width,height:900})
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
      assert.equal(await page.locator('#live tbody tr').count(),3)
      assert.equal(await page.locator('#zoom option').count(),10)
      await page.click('#world')
      assert.equal(await page.inputValue('#zoom'),'4')
      await page.click('#world')
      assert.equal(await page.inputValue('#zoom'),'-1')
      await page.click('#jumps button:first-child')
      assert.equal(await page.inputValue('#time'),'0')
      await page.click('#play')
      await page.waitForFunction(()=>Number(document.querySelector('#time').value)>0)
      await page.click('#jumps button:last-child')
      assert.equal(await page.innerText('#play'),'播放')
      await page.selectOption('#metric','regions')
      assert.match(await page.innerText('#chartnote'),/外採房/)
      if(process.env.V22_SCREENSHOT && width===1360) await page.screenshot({path:process.env.V22_SCREENSHOT,fullPage:true})
    }
    for (const v of data.variants) {
      const row=data.matches.find(m=>m.variant===v)
      if(!row) continue
      await page.click('[data-version="'+v+'"][data-seed="'+row.seed+'"]')
      await page.waitForSelector('#replay:visible')
      assert(page.url().endsWith('#'+[v,row.seed,row.n,-1].join('/')))
      assert.equal(await page.isVisible('#axes'),v==='V22')
      if (v==='V22') assert.equal(await page.locator('#axes meter').count(),6)
    }
    const row=data.matches[0]
    await page.goto(site+'#'+row.variant+'/'+row.seed+'/100/2')
    await page.waitForFunction(()=>document.getElementById('zoom').value==='2')
    assert.equal(await page.inputValue('#time'),'1')
    assert.deepEqual(errors,[])
    console.log('V22 web OK',data.matches.length,'replays')
  } finally {
    if(browser) await browser.close()
    if(server) server.close()
  }
}
main().catch(err=>{console.error(err);process.exitCode=1})
