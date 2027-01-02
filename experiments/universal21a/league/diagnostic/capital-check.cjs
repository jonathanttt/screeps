'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
async function run(site){
  const local=!site.startsWith('https://'),host=local?'https://local.test/':site
  const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']})
  try{
    const p=await b.newPage({viewport:{width:1220,height:960}}),errors=[]
    p.setDefaultTimeout(12000)
    p.on('pageerror',e=>errors.push(e.message))
    if(local)await p.route(host+'**',async r=>{
      const u=new URL(r.request().url())
      if(!/^\/v22\/(?:capital|four)\/[a-z0-9.-]+$/.test(u.pathname))return r.fulfill({status:404})
      const file=path.resolve(site,u.pathname.slice(1))
      const contentType={'.html':'text/html;charset=utf-8','.js':'text/javascript','.bin':'application/octet-stream'}[path.extname(file)]
      return r.fulfill({body:fs.readFileSync(file),contentType})
    })
    await p.goto(host+'v22/capital/index.html?test=round')
    async function ready(){
      await p.waitForFunction(()=>document.querySelector('#hint').textContent!=='載入回放中…')
      assert.equal(await p.locator('#hint').textContent(),'')
      assert.equal(await p.locator('#live tbody tr').count(),4)
      assert.equal(await p.locator('#trend polyline').count(),4)
      const check=await p.evaluate(()=>{
        const c=document.querySelector('#map'),ctx=c.getContext('2d')
        return [ctx.getImageData(60,60,1,1).data[3],document.documentElement.scrollWidth<=innerWidth,
          /NaN|undefined|null/.test(document.body.innerText)]
      })
      assert.deepEqual(check,[255,true,false])
    }
    await ready()
    const count=await p.locator('#seat option').count(),versions=await p.locator('#switch button').count()
    if(!process.env.CAPITAL_PREVIEW)assert.equal(count,4)
    for(const width of [1220,360]){
      let checked=0
      await p.setViewportSize({width,height:900})
      for(let i=0;i<count;i++){
        await p.selectOption('#seat',String(i))
        await ready()
        const n=await p.locator('#switch button').count()
        for(let k=0;k<n;k++){
          checked++
          await p.locator('#switch button').nth(k).click()
          await ready()
          const data=await p.evaluate(()=>{
            $('slider').value=400
            $('slider').dispatchEvent(new Event('input'))
            return [item().final.score,frame.rows[item().seat][0],frame.tick,item().variant,label(item().seat)]
          })
          assert.equal(data[0],data[1])
          assert.equal(data[2],20000)
          assert.equal(data[3],data[4])
          const deltas=await p.evaluate(()=>{
            const a=item().seat,b=frame.rows.map((r,i)=>i).filter(i=>i!==a).sort((i,j)=>frame.rows[j][0]-frame.rows[i][0])[0]
            return [0,40].map(n=>{
              $('cashSpan').value=n
              $('cashSpan').dispatchEvent(new Event('change'))
              const gain=i=>frame.rows[i][3]-(n?tri.frames[400-n].rows[i][3]:0)
              const sum=[...$('cashBars').querySelectorAll('b')].reduce((s,t)=>s+Number(t.textContent.replaceAll(',','')),0)
              return sum-(gain(a)-gain(b))
            })
          })
          assert.deepEqual(deltas,[0,0])
          assert.deepEqual(await p.evaluate(()=>Array.from($('split').querySelectorAll('td')).slice(1).map(t=>Number(t.textContent.replaceAll(',','')))),
            await p.evaluate(()=>Object.values(item().split)))
          await p.locator('#events button').first().click()
          await p.locator('#map').click()
          assert.notEqual(await p.inputValue('#zoom'),'-1')
          await p.locator('#map').click()
          assert.equal(await p.inputValue('#zoom'),'-1')
        }
      }
      if(await p.locator('#branches').isVisible()){
        assert.equal(await p.locator('#pierRows tbody tr').count(),4)
        for(const seat of ['0','1','2']){
          await p.selectOption('#shiftSeat',seat)
          const count=seat==='0'?4:2
          for(const id of ['shiftRows','shiftCargo'])assert.equal(await p.locator('#'+id+' tbody tr').count(),count)
          for(let i=0;i<count;i++){
            await p.selectOption('#shiftTrial',String(i))
            assert.equal(await p.locator('#shiftPlot rect').count(),93)
            assert((await p.locator('#shiftStaff tbody tr').count())>0)
            assert((await p.locator('#shiftDecision').textContent()).includes(i<count/2?'Last':'Shift'))
          }
        }
        assert.equal(await p.locator('#lastLeg tbody tr').count(),4)
        for(const i of ['0','1','2']){
          await p.selectOption('#commandSeat',i)
          assert.equal(await p.locator('#commandRows tbody tr').count(),5)
          assert((await p.locator('#commandTargets').textContent()).length>5)
          assert((await p.locator('#commandOrders').textContent()).length>5)
        }
        for(const i of ['0','1']){
          await p.selectOption('#forkSeat',i)
          assert.equal(await p.locator('#repeatSpawn tbody tr').count(),2)
          assert.equal(await p.locator('#slot').isVisible(),i==='1')
          if(i==='1')assert.equal(await p.locator('#slotRows tbody tr').count(),3)
          assert.equal(await p.locator('#loan').isVisible(),i==='1')
          if(i==='1')assert.equal(await p.locator('#loanRows tbody tr').count(),4)
          for(const k of ['builder','guard']){
            assert.equal(await p.locator('#'+k+'Rows tbody tr').count(),4)
            await p.locator('#'+k+'Start a').click()
            await ready()
            assert.deepEqual(await p.evaluate(()=>[item().index,item().variant,frame.tick]),[3+Number(i),'Charter',k==='builder'?8000:14000])
          }
        }
      }
      if(checked>20){
        assert([24,28,32,34].includes(checked))
        if(checked>=32){
          for(const i of ['0','1']){
            await p.selectOption('#signalSeat',i)
            for(const who of ['Harbor','Dividend','Pace']){
              await p.selectOption('#signalEnemy',who)
              assert.equal(await p.locator('#signalFunnel tbody tr').count(),+i?3:4)
              assert((await p.locator('#signalGames thead').innerText()).includes(who))
            }
            await p.locator('#signalGames a').last().click()
            await ready()
            assert.deepEqual(await p.evaluate(()=>[item().index,item().variant,frame.tick]),[+i?4:1,'Circuit',20000])
            const jumps=p.locator('#signalChanges a')
            if(await jumps.count()){
              const q=await jumps.first().evaluate(a=>[+a.dataset.version,50*a.dataset.frame])
              await jumps.first().click()
              await ready()
              assert.deepEqual(await p.evaluate(()=>[arm,frame.tick]),q)
            }
          }
        }
        if(checked>=28){
          await p.selectOption('#macroSeat','hard')
          await p.selectOption('#macroTime','3')
          assert.equal(await p.locator('#macroTable tbody tr').count(),12)
          assert.match(await p.locator('#macroNote').textContent(),/8 局我方.*8 局無法.*12 局達不到/)
          await p.locator('#mines summary').click()
          assert.equal(await p.locator('#mineTable tbody tr').count(),12)
          assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
          await p.locator('#mines summary').click()
          await p.selectOption('#macroSeat','all')
          await p.selectOption('#macroTime','0')
          assert.equal(await p.locator('#macroTable tbody tr').count(),24)
          for(const k of [0,1]){
            await p.selectOption('#siteSeat',String(k))
            for(const [i,t] of [500,1000,5000,10000,15000,20000].entries()){
              await p.selectOption('#siteTime',String(i))
              const choices=checked===34?4:3
              assert.equal(await p.locator('#siteCosts tbody tr').count(),choices)
              assert.equal(await p.locator('#siteRoutes tbody tr').count(),choices)
              const nth=(i+k)%choices
              await p.locator('#siteTable a').nth(nth).click()
              await ready()
              assert.deepEqual(await p.evaluate(()=>[item().index,item().variant,frame.tick]),
                [3+k,['Dry','Berth','Tap','NetCarry'][nth],t])
            }
          }
        }
        assert.equal(await p.locator('#retryStats tbody tr').count(),4)
        assert.equal(await p.locator('#scoutStats tbody tr').count(),4)
        await p.locator('#sight summary').click()
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
        await p.locator('#sight summary').click()
        assert.equal(await p.locator('#pressureRows tbody tr').count(),2)
        await p.selectOption('#pairMenu','0')
        await p.locator('#segmentRows a').nth(5).click()
        await ready()
        assert.deepEqual(await p.evaluate(()=>[item().title,frame.tick]),['Dry 重跑',10000])
        await p.locator('#scoutStats a').last().click()
        await ready()
        assert(await p.evaluate(()=>item().variant==='Itinerary'&&frame.tick===Math.ceil(item().scouting.first/50)*50))
      }
      if(versions>=4){
        for(let i=0;i<count;i++){
          await p.selectOption('#focus',String(i))
          for(const k of [0,1,2,3]){
            await p.selectOption('#stage',String(k))
            const [a,b,d]=await p.locator('#assets tbody tr').evaluateAll(rs=>rs.map(r=>Array.from(r.cells).slice(1).map(c=>c.textContent.replaceAll(',',''))))
            for(let j=0;j<d.length;j++)if(a[j]==='—')assert.equal(d[j],'—')
            else assert.equal(+d[j],+b[j]-a[j])
          }
        }
        await p.locator('#jump button').last().click()
        await ready()
        assert.equal(await p.evaluate(()=>item().variant),'Dry')
        await p.locator('#earlier').click()
        assert.equal(await p.inputValue('#instant'),'142')
        await p.locator('#pivot').click()
        assert.equal(await p.inputValue('#instant'),'143')
        assert.equal(await p.locator('#payment tbody tr').count(),2)
        assert.deepEqual(await p.locator('#payment tbody tr').evaluateAll(rs=>rs.map(r=>r.cells[5].textContent)),['700','500'])
        assert.equal(await p.locator('#clash tbody tr').count(),4)
        assert.equal(await p.locator('#window tbody tr').count(),14)
        assert(await p.evaluate(()=>!document.querySelector('#clock').innerText.match(/undefined|NaN/)))
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      }
      if(versions>=5){
        assert.equal(await p.locator('#delayRows tbody tr').count(),4)
        assert.equal(await p.locator('#rotateTable tbody tr').count(),8)
        await p.selectOption('#rotMetric','net')
        await p.selectOption('#rotEnd','0')
        await p.locator('#delayRows a').first().click()
        await ready()
        assert.deepEqual(await p.evaluate(()=>[item().variant,frame.tick===Math.ceil(item().delayed.first/50)*50]),['DryWindow',true])
      }
      if(versions>=3){
        assert.equal(await p.locator('#funnel tbody tr').count(),4)
        await p.locator('[data-frame="266"]').click()
        await ready()
        assert.deepEqual(await p.evaluate(()=>[item().index,item().variant,frame.tick]),[7,'Charter',13300])
        assert.equal(await p.locator('#cases button').count(),2)
        for(const b of await p.locator('#cases button').all()){
          await b.click()
          assert.equal(await b.getAttribute('aria-pressed'),'true')
          assert.equal(await p.locator('#tests tbody tr').count(),5)
          await p.locator('#yield summary').click()
          assert.equal(await p.locator('#pickup tbody tr').count(),3)
          assert.equal(await p.locator('#reconcile tbody tr').count(),await b.getAttribute('value')==='7'?7:6)
          assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
          await p.locator('#yield summary').click()
        }
      }
      if(versions>=2){
        await p.locator('[data-target="7"]').first().click()
        await ready()
        assert.equal(await p.evaluate(()=>item().index),7)
        assert.equal(await p.evaluate(()=>frame.tick),20000)
      }
      await p.locator('#trend').click()
      const before=await p.inputValue('#slider')
      await p.locator('#play').click()
      await p.waitForFunction(x=>document.querySelector('#slider').value!==x,before)
      await p.locator('#play').click()
      await ready()
      console.log(width,checked,'replays')
      if(!local)break
    }
    assert.deepEqual(errors,[])
  }finally{await b.close()}
}
run(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1})
