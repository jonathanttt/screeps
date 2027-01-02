'use strict'
const $=id=>document.getElementById(id),fmt=x=>x==null?'—':x.toLocaleString('en-US',{maximumFractionDigits:2})
const {survey,upgrade,medic,route}=snapshot
function table(id,header,body){
  const t=document.createElement('table')
  for(const row of [header,...body]){
    const r=t.insertRow()
    for(const v of row){
      const c=document.createElement(row===header?'th':'td')
      c.textContent=v
      r.append(c)
    }
  }
  $(id).replaceChildren(t)
}
const others=survey.rows.filter(x=>x.rcl>=6&&x.room!=='E53N17')
$('scope').textContent='T'+fmt(survey.start)+'–'+fmt(survey.end)+'，25 房公開快照。其他 '+others.length+' 間 RCL 6 以上房間中，有 '+others.filter(x=>x.terminal&&x.lab&&x.extractor).length+' 間同時具備 Terminal、Lab 和開採器。'
for(const x of [...survey.rows].sort((a,b)=>+b.room.slice(4)-a.room.slice(4)||a.room.localeCompare(b.room))){
  const btn=document.createElement('button')
  btn.className=x.room==='E53N17'?'us':x.boosts?.length?'boost':x.lab?'lab':''
  btn.append(x.room,document.createElement('br'),(x.ore||'—')+' · '+(x.rcl?'RCL '+x.rcl:x.reserved?'預約':'無主'))
  btn.onclick=()=>{
    for(const b of $('map').children)b.setAttribute('aria-pressed',String(b===btn))
    $('focus').textContent=x.room+'　'+x.sources+' 座能源礦，'+x.ore+' '+fmt(x.remaining)+(x.rcl?'。Lab '+x.lab+' 座，內有 '+(x.labs.join('、')||'空槽或未觀測到藥劑')+'。房主單位強化　'+(x.boosts.join('、')||'未觀測到')+'。':'。此處未觀測到房主。')
  }
  $('map').append(btn)
  if(x.room==='E51N16')btn.click()
}
table('exp',['藥劑','10 WORK 實測','2 × 5 折算','強化能源','10 WORK 每能源進度¹'],upgrade.lanes.map((x,i)=>[x.compound||'無',fmt(x.progress),fmt(2*snapshot.five.lanes[i].progress),fmt(x.boostEnergy),fmt(x.pointsPerTotalEnergy)]))
table('med',['每 tick 傷害','無醫護','單 HEAL','單 HEAL ＋ LO','雙 HEAL'],[10,20,30].map(n=>[n,...['none','single','LO','double'].map(m=>{
  const l=medic.lanes.find(x=>x.incoming===n&&x.medic===m)
  return l.death?'T'+l.death:'存活'
})]))
table('paths',['從相鄰格到工作格','主房最短步數','南房最短步數','運回主房','運回南房'],Object.entries({northSource:'近能源礦',southSource:'遠能源礦',controller:'控制器',L:'L 礦'}).map(([k,label])=>[label,route.remote[k].steps,route.local[k].steps,route.remote[k].returnCost,route.local[k].returnCost]))
$('cmd').value=snapshot.cmd
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(snapshot.cmd);$('copy').textContent='已複製'}catch{$('cmd').select();$('copy').textContent='已選取，請按 Ctrl+C'}
}
const sample={credits:10000,energyPerCredit:2}
for(const [k,price] of Object.entries({L:1,LO:3,GH:3,GH2O:6,XGH2O:10}))sample[k]={amount:300,price,fee:10}
function draw(){
  const mode=$('mode').value,labs=+$('infra').value
  const field=id=>{const f=$(id);return f.value&&f.validity.valid&&Number.isInteger(+f.value)?+f.value:+f.defaultValue}
  let market=mode==='sample'?sample:null
  let tag=market?'示例行情。每信用點折 2 能源，每批運費 10 能源。':'無報價。只顯示可付上限，不假設免費取得。'
  if(mode==='own'){
    $('quote').open=true
    try{
      const x=JSON.parse($('raw').value)
      if(!x.quotesOnly||x.amount!==300||!x.market||x.shard!=='shard3'||x.home!=='E53N17')throw Error()
      market=x.market
      tag='shard3 E53N17 · T'+Number(x.tick)+'，若沒有匯率或足量賣單，對應欄位留白。'
    }catch{tag='等待 E53N17 的 300 單位查價 JSON。'}
  }
  $('tag').textContent=tag
  const a=rank({workers:+$('workers').value,productive:field('work'),market,build:labs?0:150000,cohorts:field('rounds')})
  table('rates',['藥劑','增加進度','可付上限','到手成本','折算剩餘'],a.rows.map(r=>[r.id,fmt(r.extra),fmt(r.cap),fmt(r.delivered),fmt(r.net)]))
  $('choice').textContent=a.choice==='wait'?'暫緩購藥。先確認有可負擔且具正收益的訂單。':'本次估算優先研究 '+a.choice+'。比較前提是強化後能持續獲得能源。'
  const b=plan({home:{rcl:6,labs,terminal:!!labs,extractor:labs===3,buildRate:10,energyBudget:200000},
    parts:10,horizon:20000,benefit:3000,market,oxygen:{amount:49360,rate:1,cost:400},
    south:{owned:false,claimable:true,upgradeRate:15,buildRate:10,extraCost:15000,netPerTick:5,amount:25240,rate:1,cost:1000}})
  const names={wait:'維持雙 HEAL',buyLO:'買 LO',buyL:'買 L 合成',mineL:'開城採 L'},reason={quote:'缺報價',credits:'缺信用點',budget:'超預算',deadline:'超時'}
  table('lo',['方案','主房建設','估計耗時','折算淨值','限制'],b.rows.slice(1).map(r=>[names[r.id],fmt(r.build),fmt(r.ready),fmt(r.net),r.reasons.map(k=>reason[k]||k).join('、')||'—']))
  $('loNote').textContent='在需要 24 點相鄰治療量的假設下，優先考慮「'+names[b.choice]+'」。'
}
for(const id of ['mode','infra','workers','work','rounds','raw'])$(id).oninput=()=>{if(id==='raw')$('mode').value='own';draw()}
draw()
