'use strict'
// node league/site/check.cjs ../../../pages-frontier
// The 500-tick demonstration is supplied in memory to this local browser only.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const {read}=require('../engine/score.cjs')
const {pair,standings}=require('../publish.cjs')
const {directory}=require('../arena.cjs')
const root=process.argv[2]
assert(root,'Supply a Pages worktree')
function example(){
  const seed=395811771
  const input=[0,1].map(leg=>path.join(directory,'P-vs-O-leg'+leg+'-'+seed+'-1-500.json.gz'))
  if(!input.every(file=>fs.existsSync(file)))return null
  const row={id:'local-smoke-test',seed,group:'train',a:'P',b:'O',ticks:500}
  const {entry,bytes}=pair(row,input.map(read))
  const data={groups:[{key:'train',ticks:500,maps:1}],pairs:[entry],standings:standings([entry])}
  assert.equal(data.standings[0].qualified,null)
  return {'manifest.json':JSON.stringify(data),[entry.file]:bytes}
}
async function check(){
  let browser,overrides
  const dir=path.resolve(root,'v22','league')
  const server=http.createServer((req,res)=>{
    const name=req.url.split('?')[0].slice('/v22/league/'.length)||'index.html'
    if(!/^[\w-]+\.(?:html|css|js|json|bin)$/.test(name))return res.writeHead(404).end()
    const file=path.join(dir,name)
    const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json'}
    res.setHeader('cache-control','no-store')
    res.setHeader('content-type',(types[path.extname(name)]||'application/octet-stream')+'; charset=utf-8')
    if(overrides?.[name])return res.end(overrides[name])
    if(!fs.existsSync(file))return res.writeHead(404).end()
    fs.createReadStream(file).pipe(res)
  })
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
    const host='http://127.0.0.1:'+server.address().port+'/v22/league/'
    const data=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')))
    assert(!data.pairs.some(p=>p.seed===395811771||p.ticks===500))
    browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']})
    const p=await browser.newPage({viewport:{width:1360,height:960}})
    p.setDefaultTimeout(8000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.goto(host)
    await p.waitForSelector('#groups button')
    assert.equal(await p.locator('#groups button').count(),3)
    for(const g of data.groups){
      await p.click('[data-stage="'+g.key+'"]')
      assert.equal(await p.locator('#pairs tbody tr').count(),data.pairs.filter(r=>r.group===g.key).length)
    }
    const row=data.pairs.find(r=>r.file&&r.progress.every(v=>v.tick>0))
    if(row){
      await p.goto(host+'#'+row.id+'/100/4')
      await p.waitForSelector('#comparison:visible')
      assert.equal(await p.inputValue('#zoom'),'4')
      assert.equal(await p.inputValue('#time'),'2')
      assert.equal(await p.locator('#ledger tbody tr').count(),6)
      for(const width of [1360,768,320]){
        await p.setViewportSize({width,height:900})
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
        await p.click('#map0')
        assert.equal(await p.inputValue('#zoom'),'-1')
        await p.click('#map1')
        assert.equal(await p.inputValue('#zoom'),'4')
        await p.click('#jumps button:first-child')
        await p.click('#play')
        await p.waitForFunction(()=>+document.getElementById('time').value>0)
        await p.click('#jumps button:last-child')
        assert.equal(await p.innerText('#play'),'播放')
        await p.selectOption('#metric','losses')
      }
    }
    overrides=example()
    if(overrides){
      await p.goto(host+'?smoke=1')
      await p.waitForSelector('#comparison:visible')
      assert.match(await p.innerText('#ranking'),/訓練完成/)
      assert.match(await p.innerText('#notice'),/平均分差/)
      assert.equal(await p.locator('#ledger tbody tr').count(),6)
    }
    assert.deepEqual(errors,[])
    console.log('League web OK, live paired preview',!!row,'in-memory smoke',!!overrides)
  }finally{
    if(browser)await browser.close()
    server.close()
  }
}
check().catch(e=>{console.error(e);process.exitCode=1})
