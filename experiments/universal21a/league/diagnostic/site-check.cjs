'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
async function run(){
  const site=process.argv[2]
  const local=!site.startsWith('https://')
  const host=local?'https://local.test/':site
  const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']})
  try{
    const p=await b.newPage({viewport:{width:1240,height:880}})
    p.setDefaultTimeout(11000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    if(local)await p.route(host+'**',async route=>{
      const u=new URL(route.request().url())
      if(!u.pathname.startsWith('/v22/'))return route.fulfill({status:404})
      const file=path.resolve(site,u.pathname.slice(1))
      const mime={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.json':'application/json'}[path.extname(file)]
      return route.fulfill({contentType:mime||'application/octet-stream',body:fs.readFileSync(file)})
    })
    await p.goto(host+'v22/diagnostic/index.html#Feed/8000/5')
    await p.waitForSelector('#proof tbody tr')
    const rows=await p.locator('#proof tbody tr').count()
    assert(rows>=4)
    if(fs.existsSync(path.resolve(__dirname,'muster-results.json'))){
      const report=require('./muster-results.json')
      assert.equal(await p.locator('#musterEffects tbody tr').count(),4)
      assert.equal(await p.locator('#postRows a').count(),require('./post-summary.json').cases.length)
      for(const s of report.samples){
        await p.selectOption('#musterPick',s.key)
        const loads=await p.locator('#musterRuns tbody tr').evaluateAll(xs=>xs.map(x=>Number(x.cells[5].innerText.replaceAll(',',''))))
        assert.deepEqual(loads,s.paths.map(x=>x.frames.at(-1).output))
      }
    }
    if(fs.existsSync(path.resolve(__dirname,'control-results.json'))){
      const {samples}=require('./control-results.json')
      assert.equal(await p.locator('#controlEffects tbody tr').count(),3)
      assert.equal(await p.locator('#controlMaps tbody tr').count(),6)
      assert.equal(await p.locator('#controlPick option').count(),samples.length)
      for(const s of samples){
        await p.selectOption('#controlPick',s.key)
        const snapshot=async id=>p.locator(id+' tbody tr').evaluateAll(xs=>xs.map(x=>Array.from(x.cells).slice(1).map(c=>Number(c.innerText.replaceAll(',','')))))
        assert.deepEqual((await snapshot('#controlValues')).map(r=>r[0]),s.paths.map(r=>r.frames.at(-1).net))
        const options=await p.locator('#controlRoom option').allTextContents()
        assert(options.length>0)
        await p.selectOption('#controlRoom',options.at(-1))
        assert.deepEqual((await snapshot('#controlMines')).map(r=>r[6]),s.paths.map(r=>r.rooms[options.at(-1)]?.mine||0))
      }
      await p.selectOption('#controlMetric','double')
      await p.locator('#controlSeek').press('Home')
      await p.waitForFunction(()=>document.getElementById('controlTime').textContent.includes('+0 tick'))
      await p.click('#controlPlay')
      await p.waitForFunction(()=>+document.getElementById('controlSeek').value>0)
      await p.click('#controlPlay')
    }
    if(fs.existsSync(path.resolve(__dirname,'fork-results.json'))){
      const f=require('./fork-results.json')
      assert.equal(await p.locator('#forkEffects tbody tr').count(),4)
      assert.equal(await p.locator('#forkCoverage tbody tr').count(),8)
      assert.equal(await p.locator('#forkTrend tbody tr').count(),8)
      assert.equal(await p.locator('#forkExamples button').count(),2)
      await p.locator('#forkExamples button').last().click()
      assert.match(await p.locator('#forkContext').innerText(),/淨收入差 -/)
      assert.equal(await p.locator('#forkPick option').count(),f.comparisons.length)
      for(const r of [f.comparisons[0],f.comparisons.at(-1)]){
        await p.selectOption('#forkPick',r.key)
        const net=await p.locator('#forkRows tbody tr').evaluateAll(xs=>xs.map(x=>Number(x.cells[1].innerText.replaceAll(',',''))))
        assert.deepEqual(net,r.arms.map(a=>a.frames.at(-1).net))
        await p.selectOption('#forkMetric','delivered')
        await p.locator('#forkSeek').press('Home')
        await p.waitForFunction(()=>document.getElementById('forkTime').textContent.includes('+0 tick'))
        await p.click('#forkPlay')
        await p.waitForFunction(()=>+document.getElementById('forkSeek').value>0)
        await p.click('#forkPlay')
        assert.equal(await p.locator('#forkOrders tbody tr').count(),4)
      }
      await p.evaluate(()=>window.scrollTo(0,0))
    }
    assert.equal(await p.locator('#hybridLinks a').count(),2)
    if(fs.existsSync(path.resolve(__dirname,'expansion-results.json')))assert.equal(await p.locator('#hybridScores tbody tr').count(),8)
    assert.equal(await p.inputValue('#zoom'),'5')
    assert.equal(await p.inputValue('#variant'),'Feed')
    assert.match(await p.innerText('#table'),/44,392/)
    await p.selectOption('#window','late')
    assert.match(await p.innerText('#table'),/23,626/)
    await p.selectOption('#variant','Rally')
    await p.waitForFunction(()=>document.getElementById('title').textContent.includes('Rally'))
    await p.locator('#orders button').first().click()
    assert(+await p.inputValue('#seek')>=160)
    assert.notEqual(await p.inputValue('#zoom'),'-1')
    await p.locator('#one').click()
    assert.equal(await p.inputValue('#zoom'),'-1')
    for(const w of [1240,375]){
      await p.setViewportSize({width:w,height:880})
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w)
    }
    if(fs.existsSync(path.resolve(__dirname,'../../v22/pressure/dispatch-results.json'))){
      if(fs.existsSync(path.resolve(__dirname,'reinvest-results.json'))){
        await p.goto(host+'v22/diagnostic/index.html?check=1#invest')
        await p.waitForSelector('#investmentReadout:visible')
        assert.equal(await p.locator('#capitalScores tbody tr').count(),8)
      }
      await p.goto(host+'v22/diagnostic/index.html?check=1#dispatch')
      await p.waitForSelector('#dispatchScores tbody tr')
      assert.equal(await p.locator('#jointLinks a').count(),2)
      assert.equal(await p.locator('#dispatchTrial option').count(),9)
      if(fs.existsSync(path.resolve(__dirname,'../../v22/pressure/blind-results.json'))){
        for(const key of ['war','sudden','brief','calm']){
          await p.selectOption('#blindTrial',key)
          assert.equal(await p.locator('#blindScores tbody tr').count(),6)
        }
        if(fs.existsSync(path.resolve(__dirname,'../../v22/pressure/split-results.json'))){
          await p.selectOption('#splitTrial','short')
          assert.equal(await p.locator('#splitScores tbody tr').count(),3)
          assert.match(await p.locator('#splitScores').innerText(),/VRelay/)
        }
      }
      for(const key of ['war','early','peace','late']){
        await p.selectOption('#dispatchTrial',key)
        assert.equal(await p.locator('#dispatchScores tbody tr').count(),4)
        assert.equal(await p.locator('#dispatchBlocks tbody tr').count(),4)
      }
    }
    await p.goto(host+'v22/diagnostic/index.html?check=1#growth')
    if(fs.existsSync(path.resolve(__dirname,'crown-quarters.json'))){
      await p.click('#matchExample')
      assert.match(await p.innerText('#matchGap'),/Crown 相對 RallyFix.*-10,533.*\+320.*-10,393.*\+460/)
      await p.selectOption('#matchBase','Civil')
      assert.match(await p.innerText('#matchGap'),/Crown 相對 Civil.*-14,834/)
      assert.match(await p.innerText('#matchMix'),/\+4,608.*-26,468/)
      assert.match(await p.innerText('#matchMines'),/W3N4 · 27,676（630）/)
      await p.click('#matchHits summary')
      assert.match(await p.innerText('#hitHeadline'),/81 \/ 892.*47 \/ 221/)
      await p.selectOption('#matchMap','293204339')
      await p.selectOption('#matchFocus','Civil')
      const hits=await p.locator('#hitEvents tbody a').evaluateAll(as=>as.map(a=>a.hash))
      assert(hits.includes('#293204339/0/15355/2/1'))
      assert.deepEqual(hits,require('./crown-interruptions.json').rows
        .filter(r=>r.high&&r.dry&&r.seed===293204339&&r.version==='Civil')
        .map(r=>'#'+[r.seed,r.rotation,r.tick-100,r.index,r.watch].join('/')))
      await p.click('#matchHits summary')
    }
    if(fs.existsSync(path.resolve(__dirname,'relief-results.json'))){
      assert(await p.locator('#relief').isVisible())
      assert.equal(await p.locator('#reliefRows tbody tr').count(),8)
      assert.equal(await p.locator('#reliefBudget tbody tr').count(),8)
      if(fs.existsSync(path.resolve(__dirname,'relief-supply-results.json'))){
        assert.equal(await p.locator('#benchRows tbody tr').count(),8)
        assert.match(await p.innerText('#benchRows'),/448 ／ 448/)
      }
      const urls=await p.locator('#reliefRows a').evaluateAll(as=>as.map(a=>a.hash))
      assert.equal(new Set(urls).size,16)
      for(const prefix of ['','relief-'])assert(urls.includes('#'+prefix+'721767551/3/7800/-1/1'))
    }
    for(const name of ['crown','atlas','picket','wing','masters','dividend','lifeline','landing','succession','harbor','pace','anchor']){
      if(!fs.existsSync(path.resolve(__dirname,name+'-quarters.json')))continue
      const jobs=require('./'+name+'-lock.json')
      await p.selectOption('#matchStudy',name)
      assert.equal(await p.locator('#matchOverall tbody tr').count(),4)
      const totals=await p.locator('#matchOverall tbody td:nth-child(2)').evaluateAll(xs=>xs.reduce((s,c)=>s+Number(c.innerText),0))
      assert(totals>0&&totals<=8)
      if(name==='wing')assert.match(await p.innerText('#matchOverall'),/Wing\s+3\s+336,477/)
      if(fs.existsSync(path.resolve(__dirname,'../four/champion.json'))){
        assert.equal(await p.locator('#leagueStages tbody tr').count(),8)
      }
      for(const j of [jobs[0],jobs[4]]){
        await p.selectOption('#matchMap',String(j.seed))
        if(name==='anchor'){
          assert.equal(await p.locator('#anchorSlots tbody tr').count(),4)
          assert.equal(await p.locator('#anchorBalance tbody tr').count(),4)
          for(const r of require('./anchor-review.json').filter(x=>x.seed===j.seed)){
            await p.selectOption('#anchorSeat',String(r.seat))
            assert.equal(await p.locator('#anchorTimeline tbody tr').count(),r.events.length)
            const mines=await p.locator('#anchorMines a').evaluateAll(as=>as.map(a=>a.hash))
            assert.deepEqual(mines,r.sites.flatMap(s=>s.cells.map(c=>'#'+[r.seed,c.rotation,10000,s.index,c.watch].join('/'))))
            const links=await p.locator('#anchorTimeline tbody a').evaluateAll(as=>as.map(a=>a.hash))
            assert.deepEqual(links,r.events.map(e=>'#'+[j.seed,r.rotation,Math.max(1,e.t-100),e.k,3].join('/')))
          }
        }
        if(name==='pace'){
          for(const id of ['paceRoles','pacePlaces','paceWhy']){
            assert(await p.locator('#'+id).isVisible())
            assert.equal(await p.locator('#'+id+' tbody tr').count(),id==='paceRoles'?3:4)
          }
          const history=require('./pace-history.json')
          assert.equal(await p.locator('#fallbackRows a').count(),history.cases.length)
          const archive=require('./pace-fronts.json')
          for(const sample of archive.filter(s=>s.seed===j.seed)){
            await p.selectOption('#frontPlayer',sample.version)
            await p.selectOption('#frontHome',sample.home)
            const refs=await p.locator('#frontMines a').evaluateAll(as=>as.map(a=>a.hash))
            assert.deepEqual(refs,sample.rooms.map(r=>'#'+[j.seed,sample.rotation,10000,r.index,sample.watch].join('/')))
          }
          const links=await p.locator('#pacePlaces a').evaluateAll(as=>as.map(a=>a.hash))
          assert.equal(links.length,8)
          for(let i=0;i<links.length;i+=2){
            const [a,b]=[links[i],links[i+1]].map(s=>s.split('/'))
            assert.equal(a[0],'#'+j.seed)
            assert.equal(b[0],a[0])
            assert.equal(a[2],b[2])
            assert.equal(jobs.find(x=>x.seed===j.seed&&x.rotation===+a[1]).roles[2],
                         jobs.find(x=>x.seed===j.seed&&x.rotation===+b[1]).roles[3])
          }
        }
        if(['lifeline','landing','succession','harbor'].includes(name)){
          await p.click('#fleetReview summary')
          assert(await p.locator('#fleetRows').isVisible())
          assert.equal(await p.locator('#fleetRows tbody tr').count(),4)
          assert.equal(await p.inputValue('#fleetPlayer'),j.versions[3])
          if(name==='succession'||name==='harbor'){
            for(const id of ['renewTotals','renewExit','renewBids','renewQueue','renewPairs']){
              assert(await p.locator('#'+id).isVisible())
              assert.equal(await p.locator('#'+id+' tbody tr').count(),4)
            }
            assert.equal(await p.locator('#renewPairs a').count(),8)
            assert.match(await p.locator('#renewTotals').textContent(),new RegExp(j.versions[3]))
            if(name==='harbor'){
              assert.equal(await p.locator('#harborTable tbody tr').count(),4)
              assert.equal(await p.locator('#harborGates tbody tr').count(),4)
              assert.equal(await p.locator('#harborHistory tbody tr').count(),4)
              const links=await p.locator('#harborTable a').evaluateAll(rows=>rows.map(a=>a.hash))
              assert.equal(links.length,8)
              assert(links.every((a,i)=>a.startsWith((i%2?'#harbor-':'#')+j.seed+'/')))
              assert((await p.locator('#fleetRows a').first().getAttribute('href')).includes('#harbor-'))
              await p.selectOption('#harborSeat','1')
              assert(await p.locator('#harborLanes tbody tr').count()>0)
            }
          }
          if(j.seed===159207163){
            assert.match(await p.locator('#fleetRows').textContent(),/22 → 1/)
            assert.equal(await p.locator('#fleetRows a').first().getAttribute('href'),'../four/#159207163/3/14050/-1/3')
          }
          await p.selectOption('#fleetPlayer',j.versions[0])
          assert((await p.locator('#fleetRows a').first().getAttribute('href')).endsWith('/-1/0'))
          await p.click('#fleetReview summary')
        }
        if(name==='landing'){
          assert.equal(await p.locator('#landingTotals tbody tr').count(),4)
          const money=await p.locator('#landingBudget tbody tr').evaluateAll(rows=>rows.map(row=>
            [...row.cells].slice(1,4).map(c=>Number(c.innerText.replaceAll(',','')))))
          assert.equal(money.length,4)
          for(const [inflow,cost,gain]of money)assert.equal(inflow-cost,gain)
          assert.equal(await p.locator('#landingPairs tbody tr').count(),4)
          const urls=await p.locator('#landingPairs tbody a').evaluateAll(as=>as.map(a=>a.hash))
          assert.equal(new Set(urls).size,8)
          assert(urls.every(url=>url.startsWith('#'+j.seed+'/')))
        }
        if(name==='lifeline'){
          assert.equal(await p.locator('#supplyRows tbody tr').count(),4)
          const links=await p.locator('#supplyRows tbody a').evaluateAll(as=>as.map(a=>a.hash))
          assert(links.every(l=>l.startsWith('#'+j.seed+'/')&&l.endsWith('/-1/3')))
          assert.equal(new Set(links).size,4)
          const cut=await p.locator('#openingRows tbody a').evaluateAll(as=>as.map(a=>a.hash))
          assert.equal(cut.length,8)
          for(let n=0;n<8;n+=2){
            const a=cut[n].split('/'),b=cut[n+1].split('/')
            assert.equal(a[0],'#'+j.seed)
            assert.equal(a[0],b[0])
            assert.equal(a[2],b[2])
            assert.equal(jobs.find(x=>x.seed===j.seed&&x.rotation===+a[1]).roles[3],
                         jobs.find(x=>x.seed===j.seed&&x.rotation===+b[1]).roles[2])
          }
        }
        if(name==='wing'){
          assert.equal(await p.locator('#wingRows tbody tr').count(),4)
          assert.equal(await p.locator('#wingReview').isVisible(),true)
        }
        if(['masters','dividend','lifeline','landing','succession','harbor','pace','anchor'].includes(name)){
          assert.equal(await p.locator('#ledgerRows tbody tr').count(),4)
          assert.equal(await p.locator('#matchLedger').isVisible(),true)
        }
        assert.equal(await p.locator('#matchSummary tbody tr').count(),4)
        assert.equal(await p.locator('#matchRoom option').count(),4)
        for(const k of [0,3]){
          await p.selectOption('#matchRoom',String(k))
          await p.selectOption('#matchPeriod',String(k))
          const hrefs=await p.locator('#matchPeriodRows tbody a').evaluateAll(as=>as.map(a=>a.hash))
          assert.deepEqual(hrefs,j.versions.map((v,n)=>{
            const job=jobs.find(x=>x.seed===j.seed&&x.roles[n]===k)
            return (name==='harbor'?'#harbor-':'#')+j.seed+'/'+job.rotation+'/'+(k*5000||1)+'/-1/'+n
          }))
        }
      }
    }
    if(fs.existsSync(path.resolve(__dirname,'captain-seats.json'))){
      assert.equal(await p.locator('#captainScores tbody tr').count(),8)
      assert(await p.locator('#seatMap option').count()>=10)
      assert.equal(await p.locator('#seatRoom option:checked').innerText(),'W1N3')
      assert.match(await p.innerText('#seatShares'),/96\.1%/)
      assert.match(await p.locator('#seatOre tbody tr').first().innerText(),/W1N4\s+231,894\s+0/)
      await p.selectOption('#seatMap','1')
      assert.match(await p.locator('#seatOre tbody tr').first().innerText(),/W1N2\s+188,824\s+0/)
      await p.selectOption('#seatRoom','0')
      assert.equal(await p.locator('#seatReplays a').count(),4)
      assert.equal(await p.locator('#seatReplays a').first().getAttribute('href'),'../four/#386749707/0/20000/-1/2')
      assert.match(await p.locator('#frontResults tbody tr').nth(1).innerText(),/65\.63%/)
      await p.selectOption('#seatMap','10')
      assert.equal(await p.locator('#seatRoom option:checked').innerText(),'W4N4')
      assert.equal(await p.locator('#seatTable tbody tr').filter({hasText:'✓'}).count(),1)
    }
    if(fs.existsSync(path.resolve(__dirname,'joint-results.json'))){
      if(fs.existsSync(path.resolve(__dirname,'joint-coverage.json'))){
        if(fs.existsSync(path.resolve(__dirname,'lease-results.json'))){
          assert.equal(await p.locator('#leaseTable tbody tr').count(),8)
          assert.match(await p.innerText('#leaseDetail'),/18,643/)
          assert.equal(await p.locator('#leaseTable a').nth(2).getAttribute('href'),'../four/#432489837/0/20000/-1/2')
          await p.selectOption('#coverageStudy','lease')
          assert.equal(await p.locator('#coverageList tbody tr').count(),47)
        }
        await p.selectOption('#coverageStudy','joint')
        assert.equal(await p.locator('#coverageList tbody tr').count(),91)
        await p.selectOption('#coverageFilter','late')
        assert.equal(await p.locator('#coverageList tbody tr').count(),20)
        const matched=await p.locator('#coverageList tbody tr').evaluateAll(rows=>rows.every(r=>{
          const [seed,rotation,tick,room,focus]=r.querySelector('a').hash.slice(1).split('/').map(Number)
          return +r.cells[0].textContent===seed&&+r.cells[1].textContent===rotation+1&&
            +r.cells[3].textContent.replaceAll(',','')===tick+100&&room>=0&&room<16&&focus===2
        }))
        assert(matched)
        await p.selectOption('#coverageFocus','Rally4')
        assert.equal(await p.locator('#coverageList tbody tr').count(),10)
        await p.selectOption('#coverageFilter','all')
        assert.equal(await p.locator('#coverageList tbody tr').count(),58)
      }
      await p.waitForSelector('#jointMeans tbody tr')
      assert.equal(await p.locator('#jointTrial option').count(),16)
      if(fs.existsSync(path.resolve(__dirname,'joint-quarters.json'))){
        assert.equal(await p.locator('#quarterScope option').count(),9)
        const fix=p.locator('#quarterTable tbody tr').nth(2)
        assert.match(await fix.innerText(),/RallyFix\s+2\.68\s+6\.25/)
        await p.selectOption('#quarterScope','5')
        assert.equal(await fix.locator('a').getAttribute('href'),'../four/#557948579/1/15000/-1/2')
        assert.match(await fix.innerText(),/83,030/)
        await p.selectOption('#quarterEnd','0')
        assert.match(await fix.innerText(),/42,966/)
        assert.equal(await fix.locator('a').getAttribute('href'),'../four/#557948579/1/1/-1/2')
      }
      assert.match(await p.locator('#jointMeans tbody tr').nth(2).innerText(),/RallyFix\s+5 \/ 8\s+7 \/ 8/)
      for(const k of ['3','4','15']){
        await p.selectOption('#jointTrial',k)
        assert.equal(await p.locator('#jointSeats tbody a').count(),4)
        const links=await p.locator('#jointSeats tbody tr').evaluateAll(rows=>rows.map(tr=>[tr.cells[0].textContent,tr.querySelector('a').hash]))
        for(const [name,hash] of links)assert.equal(+hash.split('/').at(-1),['V22Fix','Yield4','RallyFix','Rally4'].indexOf(name))
      }
    }
    await p.waitForSelector('#growthLinks a')
    assert.equal(await p.locator('#growthLinks a').count(),2)
    if(fs.existsSync(path.resolve(__dirname,'growth-results.json'))){
      assert.equal(await p.locator('#spawnScores tbody tr').count(),8)
      assert.equal(await p.locator('#growthMean tbody tr').count(),4)
      assert.match(await p.locator('#growthMean tbody tr').last().innerText(),/54\s+29$/)
    }
    if(fs.existsSync(path.resolve(__dirname,'../../v22/pressure/lab/cpu-results.json'))){
      await p.goto(host+'v22/diagnostic/index.html?test=1#cpu')
      await p.waitForSelector('#cpuTable tbody tr')
      assert.equal(await p.locator('#freightTable tbody tr').count(),3)
      assert.equal(await p.locator('#cpuTable tbody tr').count(),4)
    }
    if(fs.existsSync(path.resolve(__dirname,'../../v22/pressure/guard-results.json'))){
      await p.goto(host+'v22/diagnostic/index.html?test=1#guard')
      await p.waitForSelector('#guardScores tbody tr')
      assert.equal(await p.locator('#guardScores tbody tr').count(),7)
      if(fs.existsSync(path.resolve(__dirname,'../../v22/pressure/gate-results.json'))){
        assert.equal(await p.locator('#gateTrial option').count(),11)
        for(const key of ['war','fresh','early','peace']){
          await p.selectOption('#gateTrial',key)
          const added=['traffic','rally'].filter(s=>fs.existsSync(path.resolve(__dirname,'../../v22/pressure/'+s+'-results.json')))
          assert.equal(await p.locator('#gateScores tbody tr').count(),4+2*added.length)
        }
      }
      for(const trial of ['late','middle','early','standard']){
        await p.selectOption('#guardTrial',trial)
        assert.equal(await p.locator('#guardCases tbody tr').count(),7)
      }
    }
    if(fs.existsSync(path.join(__dirname,'long-results.json'))){
      const study=require('./long-results.json')
      await p.goto(host+'v22/diagnostic/index.html?test=long#long/7')
      await p.waitForSelector('#longBoard tbody tr')
      assert.equal(await p.inputValue('#longPick'),'7')
      assert.equal(await p.locator('#longSummary tbody tr').count(),study.length)
      assert.equal(await p.locator('#longBoard tbody tr').count(),8)
      for(const round of study){
        if(study.length>1)await p.selectOption('#longArm',round.variant)
        for(const r of round.rows){
          await p.selectOption('#longPick',String(r.index))
          assert.equal(new URL(p.url()).hash,'#long/'+r.index)
          for(const [k,x] of r.data.entries()){
            await p.selectOption('#longTime',String(k))
            assert.equal(await p.locator('#longDetails tbody tr').count(),4)
            assert.equal(await p.locator('#longVersions a').count(),study.length)
            assert.equal(await p.locator('#longVersions a').last().getAttribute('href'),'../four/#'+study.at(-1).variant.toLowerCase()+'-'+[r.seed,r.rotation,x[0].t,-1,3].join('/'))
            const anchor=p.locator('#longDetails a').first()
            assert.equal(await anchor.innerText(),round.variant)
            assert.equal(await anchor.getAttribute('href'),'../four/#'+round.variant.toLowerCase()+'-'+[r.seed,r.rotation,x[0].t,-1,3].join('/'))
          }
        }
      }
    }
    if(fs.existsSync(path.join(__dirname,'clear-results.json'))){
      for(const m of require('./long-results.json').find(x=>x.variant==='Clear').rows){
        const key='clear-'+m.seed
        await p.goto(host+'v22/four/index.html?test=clear#'+key+'/'+m.rotation+'/20000/-1/3')
        await p.waitForFunction(([key,n])=>document.getElementById('seed')?.value===key&&
          document.getElementById('boardTime')?.textContent==='第 '+n+' 局 · T20,000 · 本局完整'&&
          document.querySelector('#focus option:checked')?.textContent==='Clear'&&
          !document.getElementById('viewer').hidden,[key,m.rotation+1])
      }
      await p.goto(host+'v22/diagnostic/index.html?test=long#long/7')
      await p.waitForSelector('#longBoard tbody tr')
    }
    if(fs.existsSync(path.join(__dirname,'outpost-results.json'))){
      const study=require('./outpost-results.json')
      await p.goto(host+'v22/diagnostic/index.html?test=outpost#outpost/north')
      await p.waitForSelector('#outpostPlot svg')
      assert.equal(await p.inputValue('#outpostPick'),'north')
      assert.equal(await p.locator('#outpostPlot polyline').count(),4)
      for(const group of study.groups){
        await p.selectOption('#outpostPick',group.scenario)
        assert.equal(new URL(p.url()).hash,'#outpost/'+group.scenario)
        for(const row of group.rows){
          await p.selectOption('#outpostMode',row.mode)
          assert.equal(await p.locator('#outpostLedger tbody tr').count(),5)
          const fmt=n=>n.toLocaleString('en-US')
          assert.equal(await p.locator('#outpostLedger .active td').nth(1).innerText(),fmt(row.frames.at(-1).afterSpawn))
          for(const k of [0,15,36]){
            await p.locator('#outpostSeek').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input'))},k)
            const text=await p.innerText('#outpostStatus')
            assert(text.startsWith('T'+fmt(row.frames[k].tick)))
            assert(text.includes(fmt(row.frames[k].afterSpawn)))
            assert((await p.innerText('#outpostLegend')).includes('西線交貨 '+fmt(row.frames[k].west)))
          }
          assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),375)
        }
      }
    }
    if(fs.existsSync(path.join(__dirname,'pursuit-results.json'))){
      const study=require('./pursuit-results.json')
      await p.goto(host+'v22/diagnostic/index.html?test=pursuit#pursuit/3')
      await p.waitForSelector('#pursuitGrid article')
      assert.equal(await p.inputValue('#pursuitPick'),'3')
      assert.equal(await p.locator('#pursuitTotals tbody tr').count(),6)
      assert.equal(await p.locator('#pursuitGrid article').count(),6)
      assert.equal(await p.locator('#pursuitPairs tbody tr').count(),8)
      await p.click('#pursuitPairs [data-pair="1"]')
      assert.equal(await p.inputValue('#pursuitArm'),'Repeat')
      assert.equal(await p.inputValue('#pursuitPick'),'1')
      assert.equal(await p.locator('#pursuitPlot a').count(),8)
      for(const m of study.matches){
        await p.selectOption('#pursuitPick',String(m.index))
        assert.equal(new URL(p.url()).hash,'#pursuit/'+m.index)
        for(const r of m.rows.slice(1)){
          await p.selectOption('#pursuitArm',r.variant)
          assert.equal(await p.locator('#pursuitRoutes tbody tr').count(),r.routes.length)
          const last=await p.locator('#pursuitPlot a').last().getAttribute('href')
          assert.equal(last,'../four/#'+r.variant.toLowerCase()+'-'+m.seed+'/'+m.rotation+'/4000/-1/3')
          assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),375)
        }
      }
    }
    if(fs.existsSync(path.join(__dirname,'reach-results.json'))){
      const study=require('./reach-results.json')
      const number=v=>v.toLocaleString('en-US',{maximumFractionDigits:2})
      await p.goto(host+'v22/diagnostic/index.html?test=reach#reach/6')
      await p.waitForSelector('#reachPages article')
      assert.equal(await p.inputValue('#reachPick'),'6')
      assert.equal(await p.locator('#reachPick option').count(),8)
      assert.equal(await p.locator('#reachPages article').count(),4)
      assert.equal(await p.locator('#reachGate tbody tr').count(),8)
      assert.equal(await p.locator('#reachTotals tbody tr').count(),4)
      assert.equal(await p.locator('#reachSeats tbody tr').count(),8)
      await p.click('#reachSeats [data-slot="7"]')
      assert.equal(await p.inputValue('#reachPick'),'7')
      assert.match(await p.innerText('#reachRival'),/-30\.61%/)
      for(const s of study.table.slice(1)){
        await p.selectOption('#reachArm',s.variant)
        assert.equal(await p.locator('#reachBridge strong').count(),7)
        const n=s.net-study.table[0].net
        assert.equal(await p.locator('#reachBridge strong').last().innerText(),(n>0?'+':'')+number(n))
        assert((await p.locator('#reachFlow').innerText()).startsWith(s.variant))
      }
      for(const m of study.matches){
        await p.selectOption('#reachPick',String(m.index))
        assert.equal(new URL(p.url()).hash,'#reach/'+m.index)
        for(const step of [1,8]){
          await p.locator('#reachSeek').evaluate((o,v)=>{o.value=v;o.dispatchEvent(new Event('input'))},step)
          assert.equal(await p.innerText('#reachTime'),'T'+number(500*step))
          const links=await p.locator('#reachPages article').evaluateAll(a=>a.map(o=>Array.from(o.querySelectorAll('a'),x=>x.hash)))
          const cells=await p.locator('#reachMoney tbody tr').evaluateAll(a=>a.map(r=>Array.from(r.cells,c=>c.textContent)))
          for(const [i,r] of m.rows.entries()){
            const prefix=i?r.variant.toLowerCase()+'-':''
            const url=t=>'#'+prefix+[m.seed,m.rotation,t,-1,3].join('/')
            assert.deepEqual(links[i],[r.mining,r.delivery,r.credit,r.rcl2,500*step].filter(x=>x!=null).map(url))
            const v=r.stages[step-1]
            assert.equal(cells[i][3],number(v.delivered))
            assert.equal(cells[i][6],number(v.decay))
            assert.equal(cells[i][12],number(v.net))
          }
          assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),375)
        }
      }
    }
    if(fs.existsSync(path.join(__dirname,'watch-results.json'))){
      const study=require('./watch-results.json')
      const volley=fs.existsSync(path.resolve(__dirname,'volley-results.json'))?require('./volley-results.json'):null
      await p.goto(host+'v22/diagnostic/index.html?test=watch#patrol/6')
      await p.waitForSelector('#patrolRuns tbody tr')
      assert.equal(await p.inputValue('#patrolPick'),'6')
      assert.equal(await p.locator('#patrolTotals tbody tr').count(),9)
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),375)
      const number=v=>v.toLocaleString('en-US',{maximumFractionDigits:2})
      for(const s of study.samples){
        await p.selectOption('#patrolPick',String(s.index))
        assert.equal(new URL(p.url()).hash,'#patrol/'+s.index)
        assert.equal(await p.locator('#patrolPlot polyline').count(),volley?4:3)
        assert.equal(await p.locator('#patrolPlot polygon').count(),volley?4:3)
        if(volley)assert.equal(await p.locator('#volleyDetails tbody tr').count(),2)
        if(fs.existsSync(path.resolve(__dirname,'watch-field.json'))){
          assert.equal(await p.locator('#fieldTotals tbody tr').count(),4)
          if(fs.existsSync(path.resolve(__dirname,'watch-gap.json'))){
            assert.equal(await p.locator('#fieldGap tbody tr').count(),4+study.samples.length)
          }
          assert.equal(await p.locator('#fieldRuns tbody tr').count(),8)
          const start=require('./watch-start.json').find(a=>a.index===s.index)
          const delivered=await p.locator('#patrolStart tbody tr td:nth-child(2)').allInnerTexts()
          assert.deepEqual(delivered,start.rows.map(r=>number(r.credited)))
        }
        assert((await p.innerText('#patrolContext')).includes(s.digest.slice(0,10)))
        assert((await p.innerText('#patrolContext')).includes((volley?8:6)+' 局共用存檔'))
        for(const j of [0,10,20]){
          await p.fill('#patrolSeek',String(j))
          const read=selector=>p.locator(selector+' tbody tr').evaluateAll(rs=>rs.map(r=>[...r.cells].map(c=>c.innerText)))
          const a=await read('#patrolRuns'),b=await read('#patrolOrders')
          for(const side of ['Harbor','Watch']){
            await p.selectOption('#patrolSide',side)
            const amounts=await p.locator('#patrolCash b').allInnerTexts()
            assert.equal(amounts.length,5)
            const delta=amounts.reduce((n,v)=>n+Number(v.replaceAll(',','')),0)
            const meanNet=arm=>s.paths.filter(r=>r.arm===arm).reduce((a,r)=>a+r.frames[j].net,0)/2
            assert.equal(delta,meanNet(side)-meanNet('Anchor'))
          }
          if(volley){
            const v=await read('#volleyDetails')
            const run=volley.samples.find(r=>r.index===s.index)
            assert.equal(v[0][1],number(run.paths[0].frames[j].net))
            assert.equal(v[1][2],number(run.paths[1].frames[j].delivered))
          }
          assert.equal(a.length,6)
          assert.equal(b.length,6)
          for(const [i,d] of s.paths.entries()){
            const f=d.frames[j]
            assert.equal(a[i][5],number(f.net))
            assert.equal(a[i][6],number(f.delivered))
            assert.equal(b[i][1],number(f.armedHere))
            assert.equal(b[i][2],number(f.armedAway))
          }
        }
        await p.selectOption('#patrolMetric','delivered')
        const total=number(s.stats.Watch.delivered)
        assert((await p.innerText('#patrolLegend')).includes(total))
        await p.selectOption('#patrolMetric','net')
      }
    }
    if(fs.existsSync(path.join(__dirname,'anchor-opening-results.json'))){
      await p.goto(host+'v22/diagnostic/index.html?test=opening#anchor/268756969/W4N4')
      await p.waitForSelector('#anchorOpening tbody tr')
      assert.equal(await p.locator('#anchorOpening tbody tr').count(),8)
      assert.equal(await p.locator('#anchorFront tbody tr').count(),8)
      assert.equal(await p.locator('#anchorSeat option:checked').innerText(),'W4N4')
      assert.equal(await p.inputValue('#matchMap'),'268756969')
      assert.equal(new URL(p.url()).hash,'#anchor/268756969/W4N4')
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),375)
      await p.selectOption('#matchMap','654740313')
      assert(await p.locator('#anchorProbe').isHidden())
    }
    await p.goto(host+'v22/diagnostic/index.html?test=1#upkeep')
    await p.waitForSelector('#costs table')
    assert.match(await p.innerText('#costTotal'),/5,312/)
    await p.fill('[name="away"]','1')
    assert.match(await p.innerText('#costTotal'),/20,312/)
    await p.fill('[name="ticks"]','0')
    assert.match(await p.innerText('#costTotal'),/整數/)
    await p.click('#initialRoad')
    assert.match(await p.innerText('#costTotal'),/5,312/)
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),375)
    assert.deepEqual(errors,[])
    console.log('Verified',rows,'rows; sensitivity tables',await p.locator('#rank tbody tr').count(),'final',await p.locator('#champ tbody tr').count())
  }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
