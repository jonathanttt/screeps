'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {chromium}=require('../../../../v14-parts/preview/node_modules/playwright-core')
const live=process.argv.includes('--live')
const preview=process.argv.indexOf('--preview')
const root=path.resolve(__dirname,preview!==-1?process.argv[preview+1]||'scratch/goal-preview':'../../../../pages-frontier/goal20')
const server=require('node:http').createServer((req,res)=>{
 const pathName=new URL(req.url,'http://localhost').pathname
 const file=path.join(root,path.basename(pathName)||'index.html')
 if(!fs.existsSync(file)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.bin':'application/octet-stream'})[path.extname(file)])
 fs.createReadStream(file).pipe(res)
})
async function check(){
 if(!live)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const url=live?'https://jonathanttt.github.io/screeps/goal20/':'http://127.0.0.1:'+server.address().port+'/'
 const d=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')))
 const records=d.rounds.filter(r=>r.file&&r.n===20000&&r.players&&r.ledger)
 assert(records.length,'Need at least one completed match')
 const first=records.find(r=>r.variant==='K'&&r.pressureCase==='standard')||records[0]
 const link=r=>url+'#'+[r.variant,r.seed,r.pressureCase,10000,-1].join('/')
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']})
 try{
 const p=await b.newPage({viewport:{width:1280,height:980}}),errors=[]
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 const ready=async()=>{
   await p.waitForFunction(()=>document.querySelector('#replay').getAttribute('aria-busy')==='false'||document.querySelector('#error').textContent!=='',null,{timeout:25000})
   assert.equal(await p.textContent('#error'),'')
   assert.equal(await p.textContent('#load'),'')
   assert(await p.textContent('#clock'))
 }
 const widths=async()=>{
   for(const width of [1280,820,660,375,320]){
     await p.setViewportSize({width,height:900})
     assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Overflow '+width)
     assert(!/NaN|undefined|Infinity/.test(await p.innerText('main')))
     assert(await p.evaluate(()=>[...document.querySelectorAll('#grid .tile')].every(x=>x.scrollWidth<=x.clientWidth+1)),'Tile overflow '+width)
   }
   await p.setViewportSize({width:1280,height:980})
 }
 const number=n=>Number(n.replaceAll(',',''))
 const amounts=r=>['V21.A','V10','V18.C'].map(v=>{
   const i=r.players.findIndex(p=>p.version===v),s=r.players[i].stats,l=r.ledger[i]
   return l.liquid+s.upgrades+(l.creepValue+l.spawningValue+l.builtValue)/2
 })
 await p.goto(link(first))
 await ready()
 assert.equal(await p.inputValue('#zoom'),'-1')
 assert.equal(await p.inputValue('#slider'),'10000')
 await p.click('#world')
 assert.equal(await p.inputValue('#zoom'),'4')
 await p.click('#world')
 await p.click('#play')
 await p.waitForFunction(()=>Number(document.querySelector('#slider').value)>10100)
 await p.click('#play')
 await p.click('#trend')
 assert(Math.abs(+await p.inputValue('#slider')-10000)<80)
 for(const id of ['home','spawn','returned','upgrades','arms','score'])await p.selectOption('#metric',id)
 await p.keyboard.press('Tab')
 await p.locator('#metric').blur()
 await p.keyboard.press('ArrowRight')
 assert.equal(+await p.inputValue('#slider')%50,0)
 const variants=new Set(records.map(r=>r.variant))
 for(const v of variants){
   if(await p.inputValue('#variant')!==v){await p.selectOption('#variant',v);await ready()}
   const rs=records.filter(r=>r.variant===v)
   const count=await p.locator('#totals strong').allTextContents()
   const goals=rs.map(r=>amounts(r))
   assert.deepEqual(count.map(c=>parseInt(c)),[rs.length,goals.filter(([a,b])=>a*5>=b*6).length,goals.filter(([a,b,c])=>a>c).length,goals.filter(([a,b,c])=>a*5>=b*6&&a>c).length])
   assert.equal(await p.locator('#grid .pending').count(),9-rs.length)
   assert.equal(await p.locator('#grid button').count(),rs.length)
   assert.equal(await p.locator('#weights tbody tr').count(),4)
   assert.equal(await p.locator('#weights tbody tr:nth-child(3) td:last-child').textContent(),rs.filter(r=>{const [a,b,c]=amounts(r);return a*5>=b*6&&a>c}).length+' / '+rs.length)
   if(v==='Press'){
     const rule=await p.textContent('#rule')
     assert(rule.includes('主房偵察')&&rule.includes('安全模式'))
     if(!rs.some(r=>r.orders.some(o=>o.tag==='raid')))assert(rule.includes('沒有派出追兵'))
   }
   for(const r of rs){
     const i=records.indexOf(r),tile=p.locator('#grid [data-match="'+i+'"]')
     const [own,ten,war]=amounts(r)
     const goal=Math.max(Math.ceil(ten*12/5)/2,war+.5)
     const result=await tile.textContent()
     assert(result.includes(own>war?'勝第三家':own===war?'與第三家平手':'負第三家'),result)
     if(own>=goal)assert(result.includes('雙達標'))
     else assert.equal(number(result.split('差 ')[1]),goal-own)
     await tile.click();await ready()
     assert.equal(p.url(),link(r).replace('/10000/','/20000/'))
     assert.deepEqual((await p.locator('#ranking .side .numbers div:first-child strong').allTextContents()).map(number),[own,ten,war])
     assert.equal(await p.locator('#flows tbody tr').count(),3)
     assert.equal(await p.locator('#hits tbody tr').count(),r.account.combat.flat().filter(c=>c.first).length)
     assert.equal(await p.locator('#orders tbody tr').count(),r.orders.length)
     const pair=['Block','Scout'].map(name=>records.find(t=>t.variant===name&&t.seed===r.seed&&t.pressureCase===r.pressureCase))
     assert.equal(await p.isVisible('#trade'),pair.every(Boolean))
     if(pair.every(Boolean)){
       assert.equal(await p.locator('#paired tbody tr').count(),pair[0].splits.length)
       const [x,y]=pair.map(amounts)
       assert.equal(number(await p.locator('#paired tbody tr:last-child td:nth-child(4)').textContent()),x[0]-x[1]-y[0]+y[1])
     }
   }
   await widths()
 }
 if(variants.size>1){
   await p.selectOption('#seed',String(first.seed))
   await p.selectOption('#mode',first.pressureCase)
   const relevant=records.filter(r=>r.seed===first.seed&&r.pressureCase===first.pressureCase)
   assert.equal(await p.locator('#compared button').count(),relevant.length)
   await p.locator('#compared [data-match="'+records.indexOf(first)+'"]').click();await ready()
   assert.equal(await p.inputValue('#variant'),first.variant)
 }
 if(await p.locator('#hits button').count()){
   await p.locator('#hits button').first().click()
   assert(+await p.inputValue('#slider')>0)
 }
 assert.deepEqual(errors,[])
 console.log('Goal 20% Edge OK',url,records.length,'matches across',variants.size,'variants; pressure matrix, thresholds, replay, combat, 320–1280px')
 }finally{await b.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
