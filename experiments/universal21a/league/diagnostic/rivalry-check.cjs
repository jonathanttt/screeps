'use strict'
const assert=require('node:assert/strict'),path=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
async function check(){
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu','--disable-background-networking']})
  try{
    const p=await browser.newPage(),errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(4000)
    await p.goto(pathToFileURL(path.resolve(process.argv[2],'v22/rivalry/index.html')).href)
    for(const width of [1152,360]){
      await p.setViewportSize({width,height:840})
      const checks=await p.evaluate(()=>{
        const el=id=>document.getElementById(id)
        function choose(id,i){
          el(id).value=String(i)
          el(id).dispatchEvent(new Event('change'))
        }
        const checkTable=id=>{
          const t=el(id)
          if(t.querySelectorAll('tbody tr').length!==4||/NaN|undefined|null/.test(t.innerText))throw Error(id)
        }
        for(const id of ['guardTable','feedTable','afterTable'])checkTable(id)
        choose('hardSeat',3)
        choose('fightTime',2)
        if(!el('guardFinding').innerText.includes('99,805'))throw Error('wrong interval')
        for(const i of [1,3,4,7]){
          choose('hardSeat',i)
          choose('attackSeat',i%2)
          checkTable('afterTable')
          for(let k=0;k<4;k++){
            choose('fightTime',k)
            checkTable('fieldTable')
            choose('attackGame',k)
            checkTable('attackTable')
          }
        }
        let n=0
        for(let i=0;i<16;i++)for(let k=0;k<3;k++){
          choose('match',i)
          choose('time',k)
          if(el('energy').innerText)throw Error('old answer')
          for(const button of el('picks').querySelectorAll('button')){
            button.click()
            if(el('energy').querySelectorAll('tbody tr').length!==9||el('final').querySelectorAll('tbody tr').length!==4)throw Error('missing result')
            n++
          }
        }
        for(let k=0;k<7;k++){
          choose('at',k)
          if(el('bill').querySelectorAll('tbody tr').length!==16)throw Error('missing replay')
          if(k===2&&!el('miss').innerText.includes('有 6 場'))throw Error('historical coverage')
        }
        choose('seat',1)
        choose('restart',1)
        if(!el('window').innerText.includes('1,948')||!el('war').innerText.includes('18,686'))throw Error('late window')
        choose('restart',0)
        if(!el('war').innerText.includes('18,412'))throw Error('early window')
        for(let i=0;i<2;i++){
          choose('cashSeat',i)
          if(el('cashflow').querySelectorAll('tbody tr').length!==9||el('cashflow').innerText.includes('NaN'))throw Error('cash')
          if(!i&&!el('cashflow').innerText.includes('11,797'))throw Error('ground')
        }
        for(const i of [0,1]){
          choose('pivotGame',i)
          if(el('pivotDelta').innerText.includes('NaN')||!el('pivotEnd').innerText.includes('%'))throw Error('pivot')
          if(i===0&&(!el('pivotLedger').innerText.includes('7,439')||!el('pivotStart').innerText.includes('-10,283')))throw Error('redirected bill')
          if(el('escortTable').querySelectorAll('tbody tr').length!==4)throw Error('escort')
          choose('tripSeat',i)
          if(!el('tradeoff').innerText.includes(i?'2,096':'4,737')||el('laps').querySelectorAll('tbody tr').length!==3)throw Error('trips')
          choose('marginSeat',i)
          if(el('split').querySelectorAll('tbody tr').length!==8||el('standing').innerText.includes('undefined'))throw Error('margin')
          if(i===1&&!el('mining').innerText.includes('3,656'))throw Error('tail')
          if(i===0&&!el('costs').innerText.includes('-11,009'))throw Error('income delta')
        }
        for(const [k,count,value] of [['dry',83,'-28,085'],['covered',28,'4,058'],['alone',4,'3,610'],['all',115,'-20,417']]){
          choose('kind',k)
          if(el('trial').options.length!==count||!el('tally').innerText.includes(value))throw Error(k)
          for(const o of el('trial').options){
            choose('trial',o.value)
            if(el('outlay').innerText.includes('NaN')||!/#(long|greed)-[0-9]+\/[0-3]\/\d+\/-1\/3$/.test(el('retryFilm').href))throw Error('retry')
          }
        }
        return [n,document.documentElement.scrollWidth]
      })
      assert.deepEqual(checks,[144,width])
      console.log(width,checks[0],'choices')
    }
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1})
