'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {chromium}=require('../../../../v14-parts/preview/node_modules/playwright-core')
const {value}=require('./model.cjs')
const live=process.argv.includes('--live')
const root=path.resolve(__dirname,process.argv.includes('--preview')?'scratch/preview':'../../../../pages-frontier/v21g')
const server=require('node:http').createServer((req,res)=>{
  const f=path.basename(new URL(req.url,'http://localhost').pathname)||'index.html'
  const file=path.join(root,f)
  if(!fs.existsSync(file)){res.writeHead(404);res.end();return}
  res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.csv':'text/csv'})[path.extname(file)])
  fs.createReadStream(file).pipe(res)
})
async function run(){
  if(!live)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base=live?'https://jonathanttt.github.io/screeps/v21g/':'http://127.0.0.1:'+server.address().port+'/'
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']})
  try{
    const page=await browser.newPage({viewport:{width:1280,height:980}}),errors=[]
    page.on('pageerror',e=>errors.push(String(e)))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    const ready=async()=>{
      await page.waitForFunction(()=>document.body.getAttribute('aria-busy')==='false',null,{timeout:15000})
      assert.equal(await page.textContent('#error'),'')
      assert(await page.isVisible('#chart'))
    }
    const read=s=>page.textContent(s)
    const update=(id,v)=>page.locator('#'+id).evaluate((el,x)=>{
      el.value=x;el.dispatchEvent(new Event('input',{bubbles:true}))
    },v)
    const checkFit=async(width,height)=>{
      await page.setViewportSize({width,height})
      await page.waitForFunction(()=>document.querySelector('#chart line')!==null)
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
      assert(overflow<=1,'Page overflow at '+width+' px: '+overflow)
      assert(!/NaN|undefined|Infinity/.test(await page.innerText('#report')))
    }
    const id=await page.request.get(base+'report.json')
    assert(id.ok())
    const data=await id.json()
    const csv=await page.request.get(base+'ledger.csv')
    assert(csv.ok())
    assert.equal((await csv.text()).trim().split('\n').length,883)
    const num=s=>Number(s.replaceAll(',',''))
    const gap=async()=>num(await read('#offset strong:last-child'))
    const approx=(a,b)=>assert(Math.abs(a-b)<.006,a+' vs '+b)
    await page.goto(base)
    await ready()
    for(const [k,[left,right]] of Object.entries(data.pairs)){
      await page.click('[data-pair="'+k+'"]')
      const s=data.sensitivity[k]
      assert.equal(s.n,6125)
      approx(await gap(),s.baseline)
      assert.equal(await page.locator('#shares .measure').count(),5)
      assert.equal(await page.locator('#maps tbody tr').count(),3)
      assert.equal(await page.locator('#swing tbody tr').count(),5)
      assert.equal(await page.locator('#hits .measure').count(),2)
      const flip=page.locator('#swing button').first()
      if(await flip.count()){
        await flip.click()
        const changed=await gap()
        assert(changed*s.baseline<0||!s.baseline,'Expected ranking flip')
        await page.click('#reset')
      }
      await update('tick',5750)
      const w={upgrade:1.25,units:0,industry:.75,defense:1,rate:1500}
      for(const [key,v] of Object.entries(w))await update(key,v)
      approx(await gap(),value(data.series[left][23],w)-value(data.series[right][23],w))
      await page.click('#reset')
      await page.click('#end')
      approx(await gap(),s.baseline)
    }
    await page.click('[data-mode="gap"]')
    assert.equal(await page.locator('#chart path').count(),1)
    await page.click('[data-mode="pace"]')
    assert.equal(await page.locator('#chart path').count(),2)
    await page.click('#chart')
    const time=await page.inputValue('#tick')
    assert(time>0&&time<12000)
    await page.waitForURL('**/#EH/'+time+'/1/0.5/0.5/0.5/0/pace')
    await page.reload()
    await ready()
    assert.equal(await page.inputValue('#tick'),time)
    assert.equal(await page.getAttribute('[data-mode="pace"]','aria-pressed'),'true')
    for(const [k,bridge] of Object.entries(data.drivers.bridge)){
      await page.selectOption('#bridgePair',k)
      for(const i of [-1,0,1,2,3]){
        await page.selectOption('#period',String(i))
        const d=i<0?bridge.total:bridge.segments[i]
        const terms=await page.locator('#drivers strong').allTextContents()
        assert.equal(terms.length,10)
        assert.equal(terms.reduce((sum,t)=>sum+num(t),0),d.upgrade)
      }
    }
    await page.selectOption('#seed','673934/2')
    assert.equal(await page.getAttribute('#F','href'),'../v21f/#F/673934/2/12000/-1')
    assert.equal(await page.getAttribute('#B','href'),'../v21f/#B/673934/2/6000/-1')
    assert.equal(await page.locator('#pressure a').count(),4)
    await page.goto(base+'#FV/0/1/0.5/0.5/0.5/3000/value')
    assert.equal(await page.inputValue('#tick'),'0')
    approx(await gap(),0)
    await page.click('#end')
    for(const width of [1280,960,768,390,320])await checkFit(width,840)
    await page.click('[data-pair="FE"]')
    await page.click('#reset')
    await page.locator('#upgrade').press('ArrowLeft')
    assert.equal(await page.inputValue('#upgrade'),'0.95')
    assert.deepEqual(errors,[])
    console.log('V21.G Edge OK',base,'five pairs, charts, weights, bridge, 320–1280px')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
