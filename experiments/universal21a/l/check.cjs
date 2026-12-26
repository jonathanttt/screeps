'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {chromium}=require('../../../../v14-parts/preview/node_modules/playwright-core')
const live=process.argv.includes('--live')
const preview=process.argv.indexOf('--preview')
const root=path.resolve(__dirname,preview!==-1?process.argv[preview+1]||'scratch/preview':'../../../../pages-frontier/v21l')
const server=require('node:http').createServer((req,res)=>{
 const pathName=new URL(req.url,'http://localhost').pathname
 const file=path.join(root,path.basename(pathName)||'index.html')
 if(!fs.existsSync(file)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.bin':'application/octet-stream'})[path.extname(file)])
 fs.createReadStream(file).pipe(res)
})
async function check(){
 if(!live)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const url=live?'https://jonathanttt.github.io/screeps/v21l/':'http://127.0.0.1:'+server.address().port+'/'
 const d=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')))
 const records=d.rounds.filter(r=>r.file&&r.n===20000&&r.players&&r.ledger)
 assert(records.length,'Need at least one completed match')
 const first=records[0]
 const link=r=>url+'#'+[r.batch,r.seed,10000,-1].join('/')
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
   for(const width of [1280,820,761,660,591,375,320]){
     await p.setViewportSize({width,height:900})
     assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Overflow '+width)
     assert(!/NaN|undefined|Infinity|V18\.C|V21\.A/.test(await p.innerText('main')))
     assert(await p.evaluate(()=>[...document.querySelectorAll('#grid .maprow')].every(x=>x.scrollWidth<=x.clientWidth+1)),'Map overflow '+width)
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
 for(const f of ['results.csv','protocol.json'])assert.equal(await p.locator('a[download][href="'+f+'"]').count(),1)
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
 await p.click('#band')
 assert(Math.abs(+await p.inputValue('#slider')-10000)<80)
 const all=d.batches
 const schedule=all.flatMap(b=>b.seeds.map(seed=>records.find(r=>r.batch===b.batch&&r.seed===seed))).filter(Boolean)
 assert.equal(schedule.length,records.length)
 for(const [i,r] of schedule.entries()){
   const row=p.locator('#military tbody tr').nth(i)
   const [us,v10,counter]=['V21.A','V10','V18.C'].map(v=>r.players.findIndex(s=>s.version===v))
   const a=r.account.sides[counter],hit=r.account.combat[counter]
   const order=r.counterOrders.find(o=>o.tag==='raid'||o.tag==='escort')
   const data=await row.locator('td').allTextContents()
   assert(data[0].includes(r.batch+' / '+r.seed))
   assert.deepEqual(data.slice(1,4).map(number),[a.raidCount,a.escortCount,a.raidCost+a.escortCost])
   const t=v=>v?'T'+v.toLocaleString('en-US'):'—'
   assert.deepEqual(data.slice(4,6),[t(order?.tick),t(hit[us].first)])
   assert.deepEqual(data.slice(6).map(number),[hit[us].strikes,hit[v10].strikes,hit[us].hpLoss,hit[v10].hpLoss])
   const m=r.counter,actions=await p.locator('#modes tbody tr').nth(i).locator('td').allTextContents()
   assert.deepEqual(actions.slice(1).map(number),[...['defend','escort','raid','survey','wait'].map(k=>m.modes[k]||0),m.shots,m.protected,m.retasks,m.retreats])
   if(!i){
     await row.locator('button').first().click();await ready()
     assert.equal(+await p.inputValue('#slider'),order?Math.ceil(order.tick/50)*50:r.n)
   }
 }
 for(const batch of ['all',...all.map(b=>String(b.batch))]){
   if(batch!=='all')await p.selectOption('#batch',batch)
   const total=all.filter(b=>batch==='all'||b.batch===+batch).flatMap(b=>b.seeds).length
   const rs=schedule.filter(r=>batch==='all'||r.batch===+batch)
   assert.equal(await p.locator('#grid .wait').count(),total-rs.length)
   assert.equal(await p.locator('#grid button').count(),rs.length)
   if(!rs.length){assert(await p.isHidden('#replay'));continue}
   await ready()
   const goals=rs.map(amounts),n=rs.length
   const both=goals.filter(([a,b,c])=>a*5>=b*6&&a>c).length
   const frac=(x,y=n)=>x+' / '+y
   assert.deepEqual(await p.locator('#totals strong').allTextContents(),[frac(n,total),frac(goals.filter(([a,b])=>a*5>=b*6).length),frac(goals.filter(([a,b,c])=>a>c).length),frac(both)])
   assert.equal(await p.locator('#weights tbody tr').count(),4)
   assert.equal(await p.locator('#weights tbody tr:nth-child(3) td:last-child').textContent(),frac(both))
   for(const [sort,key] of [['weak',([a,b])=>a/b],['third',([a,b,c])=>a-c],['gap',([a,b,c])=>-Math.max(0,Math.ceil(b*12/5)/2-a,c+.5-a)]]){
     await p.selectOption('#sort',sort)
     const ids=await p.locator('#grid button').evaluateAll(bs=>bs.map(b=>+b.dataset.match))
     assert.deepEqual(ids.map(i=>key(amounts(records[i]))),goals.map(key).sort((a,b)=>a-b))
   }
   await p.selectOption('#sort','original')
   await widths()
   if(batch==='all')continue
   for(const r of rs){
     const i=records.indexOf(r),tile=p.locator('#grid [data-match="'+i+'"]')
     const [own,ten,war]=amounts(r)
     const goal=Math.max(Math.ceil(ten*12/5)/2,war+.5)
     const result=await tile.textContent()
     assert(result.includes(own>war?'勝 ':own===war?'平手':'負 '),result)
     if(own>=goal)assert(result.includes('雙達標'))
     else assert.equal(number(result.split('差 ')[1]),goal-own)
     await tile.click();await ready()
     assert.equal(p.url(),link(r).replace('/10000/','/20000/'))
     assert.deepEqual((await p.locator('#ranking .side .numbers div:first-child strong').allTextContents()).map(number),[own,ten,war])
     assert.equal(await p.locator('#flows tbody tr').count(),3)
     assert.equal(await p.locator('#hits tbody tr').count(),r.account.combat.flat().filter(c=>c.first).length)
     assert.equal(await p.locator('#orders tbody tr').count(),r.orders.length+r.counterOrders.length)
     assert(!/NaN|undefined|Infinity|V18\.C|V21\.A/.test(await p.innerText('main')))
     if(await p.locator('#hits button').count()){
       await p.locator('#hits button').first().click()
       assert(+await p.inputValue('#slider')>0)
     }
     if(await p.locator('#samples button').count()){
       const mode=p.locator('#samples button').first()
       const tick=await mode.getAttribute('data-t')
       await mode.click()
       assert.equal(await p.inputValue('#slider'),tick)
     }
   }
 }
 await p.goto(url+'field.html')
 const notes=async()=>p.waitForSelector('#board:visible',{timeout:22000})
 await notes()
 assert.equal(await p.locator('#paths canvas').count(),3)
 if(!live)await p.screenshot({path:path.join(__dirname,'scratch','field.png'),fullPage:true})
 for(const width of [1280,912,745,375,320]){
   await p.setViewportSize({width,height:820})
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Field overflow '+width)
 }
 await p.setViewportSize({width:1280,height:980})
 await p.fill('#note','只留在測試用的獨立瀏覽器')
 await p.reload();await notes()
 assert.equal(await p.inputValue('#note'),'只留在測試用的獨立瀏覽器')
 for(const r of records){
   if(+await p.inputValue('#map')!==r.seed)await p.selectOption('#map',String(r.seed))
   await notes()
   assert((await p.textContent('#number')).includes(String(r.seed)))
   if(r!==first)assert.equal(await p.inputValue('#note'),'')
   assert(!/NaN|undefined|Infinity/.test(await p.innerText('#board')))
   await p.click('[data-stop=end]')
   assert.equal(await p.textContent('#tick'),'T20,000')
   assert.equal(await p.getAttribute('#match','href'),'./#'+r.batch+'/'+r.seed+'/20000/-1')
   await p.click('[data-stop=guard]')
   assert((await p.getAttribute('#link0','href')).includes('/'+r.seed+'/'))
 }
 await p.click('#link1')
 await ready()
 assert.equal(await p.getAttribute('#inspect','href'),'field.html#'+records.at(-1).seed+'/'+await p.inputValue('#slider'))
 assert.deepEqual(errors,[])
 console.log('V21.L Edge OK',url,records.length,'matches across',all.length,'batches; thresholds, ordering, replay, combat, 320–1280px')
 }finally{await b.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
