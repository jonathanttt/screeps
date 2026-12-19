'use strict'
// Keep the paired map and metrics on the shared renderer used by V17–19.
;(()=>{
 const cfg=globalThis.retestConfig,base=cfg.showLogistics
 const get=id=>document.getElementById(id)
 const n=x=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:2}):'—'
 const delta=x=>(x>0?'+':'')+n(x)
 const grade=x=>x.rcl5!=null?'T'+n(x.rcl5):'差 '+n(x.missing)
 const highlight=x=>'<span class="'+(x>0?'rescued':x<0?'regressed':'')+'">'+delta(x)+'</span>'
 const loc=(x,t,focus)=>'#'+x.seed+'/'+Number(x.side==='SE')+'/'+t+'/'+(focus??(x.side==='SE'?9:1))
 const link=(x,t,focus)=>'<a href="'+loc(x,t,focus)+'">'+x.seed+' '+(x.side==='SE'?'東南':'西北')+' ↗</a>'
 function fill(id,headers,rows){
   get(id).innerHTML='<table><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(([first,...cols])=>'<tr><th scope="row">'+first+'</th>'+cols.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
 }
 async function tableB(){
   const res=await fetch('outcome.json'+location.search,{cache:'no-cache'})
   if(!res.ok)throw Error('HTTP '+res.status)
   const result=await res.json(),rows=result.seats
   if(!rows.length||!rows.every(s=>s.v19b&&s.v18))throw Error('尚無配對')
   const guard=rows.find(x=>x.v18.rcl5!=null)
   const diff=result.targetReduction
   get('outcome').textContent='原本逾時的起點救回 '+result.rescued+' / '+result.targets+'，合計'+(diff>=0?'少欠 ':'多欠 ')+n(Math.abs(diff))+' 點。'+
    (guard?'950101 西北'+(result.retained?'守住，於 '+grade(guard.v19b)+' 達標。':'退步，'+grade(guard.v19b)+' 點。'):'950101 西北尚待核對。')
   const table=rows.map(x=>{
    const b=x.v19b,t=b.rcl5??30000
    const prev=x.v19?'<a href="../v19/'+loc(x,t)+'">'+grade(x.v19)+'</a>':'—'
    const label={rescued:'救回',retained:'守住',regressed:'退步',missedBoth:'仍逾時'}[x.change]
    return [link(x,t),label,grade(x.v18),prev,grade(b),highlight(x.deficitReduction),highlight(x.v18.rcl4-b.rcl4)]
   })
   fill('changesBody',['地圖 / 起點','結果','V18','V19','V19B','少欠點數','RCL 4 提早 tick'],table)
   fill('ledgerB',['地圖 / 起點','截止','卸貨','車隊支出','預約支出','淨增益'],rows.map(x=>{
    const a=x.v18.account,b=x.v19b.account
    return [link(x,b.tick), 'T'+n(b.tick),delta(b.returned-a.returned),delta(b.spent-a.spent),delta(b.claims-a.claims),highlight(b.net-a.net)]
   }))
   const display=(v,x,k)=>{
    if(!v)return '—'
    const f=v.station
    if(k==='dry')return n(f.dryPct)
    if(!f.stalledTicks)return '0'
    return '<a href="'+(v===x.v19?'../v19/':'')+loc(x,f.ended,11)+'" title="最長停頓 '+n(f.longestGap)+' tick">'+n(f.stalledTicks)+' ↗</a>'
   }
   fill('deliveryB',['地圖 / 起點','空手 % V18','V19','V19B','停頓 tick V18','V19','V19B'],rows.map(x=>{
    const a=[x.v18,x.v19,x.v19b]
    return [link(x,x.v19b.station.from,11),...a.map(v=>display(v,x,'dry')),...a.map(v=>display(v,x,'stall'))]
   }))
   fill('forecastB',['地圖 / 起點','紀錄至','加車通過','擋下加車','斷糧預警','指定優先車'],rows.map(x=>{
    const f=x.v19b.forecast
    return [link(x,f.tick,11),'T'+n(f.tick),n(f.gate),n(f.blocked),n(f.risk),n(f.priority)]
   }))
 }
 // Count only full grid intervals between RCL 3 and first RCL 5 or timeout.
 function stalls({races,side,seed,labels,openRace,views}){
  const panel=get('dryB'),view=views.findIndex(v=>v.kind==='controller')
  panel.replaceChildren()
  races.forEach((r,j)=>{
    const m=r.players[side].milestones
    const samples=r.frames.filter(f=>f.tick%50===0&&f.tick>=m.rcl3&&f.tick<=(m.rcl5??r.end))
    const bins=Array.from({length:60},()=>[])
    for(let k=1;k<samples.length;k++){
     const a=samples[k-1],b=samples[k]
     if(b.tick-a.tick!==50)continue
     bins[Math.floor((b.tick-1)/500)].push({t:b.tick,stall:b.scores[side].upgrades===a.scores[side].upgrades})
    }
    const title=document.createElement('b')
    title.className=j?'new':'old'
    title.textContent=labels[j]+' · '+bins.flat().filter(p=>p.stall).length+' 段'
    const strip=document.createElement('div')
    strip.className='strip'
    bins.forEach((bin,k)=>{
     const b=document.createElement('button'),stops=bin.filter(x=>x.stall)
     b.title=labels[j]+'　T'+n(k*500)+'–'+n((k+1)*500)+'　'+(bin.length?'停頓 '+stops.length+' 段':'未取樣')
     b.setAttribute('aria-label',b.title)
     if(stops.length)b.className='hit'
     b.disabled=!bin.length
     b.onclick=()=>{
      openRace(seed,side,(stops[0]||bin[0]).t,null,view)
      get('picker').scrollIntoView()
     }
     strip.append(b)
    })
    panel.append(title,strip)
  })
  const tag=document.createElement('span'),ticks=document.createElement('div')
  tag.textContent='每段 50 tick'
  ticks.className='ticks'
  ticks.innerHTML=[0,10000,20000,30000].map(t=>'<span>T'+n(t)+'</span>').join('')
  panel.append(tag,ticks)
 }
 Object.assign(cfg,{keys:['v18','v19b'],labels:['V18','V19B'],showProgress5:true,
   showLogistics(args){base(args);stalls(args)}
 })
 tableB().catch(e=>{get('outcome').textContent='尚無法載入比較表。'+e.message})
})()
