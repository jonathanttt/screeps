'use strict'
const $=id=>document.getElementById(id)
const num=n=>n==null?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:1})
const tick=t=>t?'T'+num(t):'—'
const opts=(k,s)=>'<option value="'+k+'">'+s+'</option>'
const table=(keys,rows)=>'<table><thead><tr>'+keys.map(k=>'<th scope="col">'+k+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(q=>'<td>'+q+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const groups={I0:'礦工門檻',I1:'持續避戰',I2:'定期追擊',I3:'觀測貨流',I4:'護航與追擊',P:'加一追兵',C:'加一外車'}
const description={
 I0:'沿用 H2，T6,001 從 F 切到 E。追加外車與第二隻外礦工時，三名健康主礦工或合計 10 WORK 都能通過礦工條件。',
 I1:'沿用 I0，轉 E 後繼續按 F 的風險判斷撤退，保留其餘主房排程。',
 I2:'沿用 I1。T3,200 起每 1,600 tick 嘗試派一隻 390 能源的追兵，搜尋 V10 鄰近的中立房。',
 I3:'沿用 I1 並自費偵察。T3,200 起檢查近 600 tick 載貨車的貨物觀測量，單方單房貨量的兩倍達 390 才提議追擊。',
 I4:'沿用 I3。活躍外礦線近 180 tick 見過武裝單位時優先護航，既有追兵也可回防。其餘時間按貨流追擊。',
 P:'I1 單次採購。出現合格機會時，花 390 能源派一隻追兵搜尋 V10 的外採線。',
 C:'I1 單次採購。出現合格機會時，花 400 能源加購一輛 4 CARRY、4 MOVE 的外礦車。'
}
const colors={'V18.C':'#ffc574','V21.A':'#78e8bf','V10':'#87baff'}
const labels={economy:'日常經營',expand:'擴張外採',reserve:'保全儲備',sprint:'衝刺科技',emergency:'緊急應變',rebuild:'重建產線',recover:'降級復原'}
const name=v=>v+' '+groups[v]
const label=p=>p.version==='V21.A'?homeTag(current):p.version
const roomName=i=>'W'+(3-i%3)+'N'+(3-Math.floor(i/3))
const seat=p=>roomName(p.room)
const who=(r,v='V21.A')=>r.players.find(p=>p.version===v)
const ours=r=>who(r).stats,rival=r=>who(r,'V10').stats

const sum=(rs,fn)=>rs.reduce((a,r)=>a+fn(r),0)
const uniq=list=>[...new Set(list)]
const signed=(x,sign=1)=>'<span class="'+(x*sign>0?'mint':x*sign<0?'loss':'')+'">'+(x>0?'+':'')+num(x)+'</span>'
let rounds,variants,current,tri,peer,frame,time=1,token=0,playId=0
const sample=v=>rounds.filter(r=>r.variant===v)
const groupBtn=v=>'<button data-v="'+v+'" aria-pressed="'+(v===current.variant)+'">'+name(v)+'</button>'
const jump=(t,s)=>'<button data-jump="'+t+'">'+s+'</button>'

const previous={717435:0,506978:1,673934:2}
const original=r=>previous[r.seed]===r.i
const sides=['V21.A','V10','V18.C']
const playersOf=r=>sides.map(v=>who(r,v))
const pct=(a,b)=>b?num(100*a/b)+'%':'—'
const homeTag=r=>r.variant
const overlayTag=r=>r.variant
const tracked=()=>current.players.indexOf(who(current))
const selected=(v,r=current)=>sample(v).find(q=>q.seed===r.seed&&q.i===r.i)
const counterpart=r=>selected($('compare').value,r)
const assets=(l,s)=>({
  cash:l.liquid,units:l.creepValue+l.spawningValue,buildings:l.builtValue,
  value:l.liquid+s.upgrades+(l.creepValue+l.spawningValue+l.builtValue)/2
})
const outcome=(r,metric='value',t=r.n,side='V21.A')=>{
 const j=r.players.indexOf(who(r,side))
 const point=t===r.n?null:r.splits.find(f=>f.tick===t)
 const l=point?point.ledger[j]:r.ledger[j],s=point?point.scores[j]:r.players[j].stats
 return metric==='value'?assets(l,s).value:s[metric]
}
const caseLink=(r,t,label)=>'<button data-case="'+rounds.indexOf(r)+'" data-t="'+t+'">'+label+'</button>'
const slot=(r,side='V21.A')=>r.players.indexOf(who(r,side))
const final=(r,side='V21.A')=>outcome(r,'value',r.n,side)
const book=(r,side)=>r.account.sides[slot(r,side)]
const incoming=(r,i,k)=>sum(r.account.combat,row=>row[i][k])
const outgoing=(r,i,k)=>sum(r.account.combat[i],q=>q[k])
const orderCost=(r,tag)=>sum(r.orders,o=>o.tag===tag?o.cost:0)
const snap=t=>t?Math.ceil(t/50)*50:20000
const names={raid:'追擊',recon:'偵察',escort:'護航',truck:'外車'}
const seats=['West','East','North']
const victim=(r,s)=>s?label(r.players[seats.indexOf(s)]||{version:s}):'—'
const source=r=>r.find(q=>q.seed===current.seed)||r[0]
const race=(r,k,t)=>sides.map(s=>outcome(r,k,t,s))
function ranks(scope='all',k='value',t=20000){
 return variants.filter(v=>v.startsWith('I')).map(v=>{
   const rs=sample(v).filter(r=>scope==='all'||r.seed===+scope)
   if(!rs.length)return null
   const results=rs.map(r=>race(r,k,t))
   const [own,ten,attacker]=sides.map((s,i)=>sum(results,a=>a[i]))
   const wins=[1,2].map(i=>results.filter(a=>a[0]>a[i]).length)
   const first=results.filter(([a,b,c])=>a>b&&a>c).length
   return {v,rs,own,ten,attacker,wins,first,delta:own-ten,diff:own-attacker}
 }).filter(Boolean).sort((a,b)=>b.own-a.own)
}
function headlines(){
 const ranking=ranks()
 if(!ranking.length)return
 const best=ranking[0],total=sum(ranking,a=>a.rs.length)
 const complete=total===15
 const top=ranking.filter(a=>a.own===best.own).map(a=>a.v).join('、')
 const pairs=sample('I1').filter(r=>selected('P',r)&&selected('C',r))
 let trial=''
 if(pairs.length===3){
   const advantage=v=>sum(pairs,r=>final(selected(v,r))-final(r))
   const p=advantage('P'),c=advantage('C')
   trial='三圖各跑 20,000 tick。比起不額外採購的 I1，追兵組終局總值合計 '+signed(p)+'，外車組 '+signed(c)+'。'
 }
 $('lead').innerHTML=complete?
   trial+'五組主測中，<b class="mint">'+top+'</b> 的總值最高'+(top===best.v?'，三場中有 '+best.first+' 場同時勝過 V10 和進攻型 V18.C。':'。'):
   '預覽中，已載入 '+total+' 場主測。請待完整結果再比較。'
 const card=(title,a,sub)=>'<button data-v="'+a.v+'"><small>'+title+' ↗</small><strong>'+name(a.v)+'</strong><small>'+sub+'</small></button>'
 const nearest=k=>ranking.slice().sort((a,b)=>b[k]-a[k])[0]
 const ten=nearest('delta'),foe=nearest('diff')
 $('highlights').innerHTML=card('經濟總值最高',best,num(best.own)+'　雙勝 '+best.first+' / '+best.rs.length+' 場')+
   card('對 V10 分差最佳',ten,signed(ten.delta)+'　領先 '+ten.wins[0]+' / '+ten.rs.length+' 場')+
   card('對進攻方分差最佳',foe,signed(foe.diff)+'　領先 '+foe.wins[1]+' / '+foe.rs.length+' 場')
}
function bridgeTable(ranking,t){
 $('bridgeNote').textContent='沿用上方地圖和結算時間，累計至 '+tick(t)+'。每組對照自己同局的 '+$('vs').value+'。'
 $('bridgeRows').innerHTML=table(['策略','主採','外礦回運','孵化節省','建設節省','維修與塔節省','其餘','升級差','資產與庫存差','總值差'],ranking.map(({v,rs})=>{
   const totals=rs.reduce((out,r)=>{
     const f=r.splits.find(p=>p.tick===t)
     for(const [role,sign] of [['V21.A',1],[$('vs').value,-1]]){
       const i=r.players.indexOf(who(r,role)),s=f.scores[i],c=f.cost[i]
       const row=[s.harvest-s.remoteHarvest,s.returned,-c.spawn,-c.build,-c.repair-c.tower,s.upgrades,assets(f.ledger[i],s).value]
       row.forEach((x,k)=>out[k]+=sign*x)
     }
     return out
   },Array(7).fill(0))
   const [home,returned,spawn,build,misc,up,total]=totals
   const other=up-home-returned-spawn-build-misc
   return [v,...[home,returned,spawn,build,misc,other,up,total-up,total].map(n=>signed(n))]
 }))
}
function leaderboard(){
 const scope=$('scope').value,k=$('order').value,t=+$('at').value
 const ranking=ranks(scope,k,t)
 if(!ranking.length)return
 bridgeTable(ranking,t)
 const lead=ranking[0],metric=$('order').selectedOptions[0].textContent
 const winners=ranking.filter(x=>x.own===lead.own).map(x=>x.v).join('、')
 $('summary').innerHTML='<b class="mint">'+winners+'</b> 的'+metric+'最高。'+lead.rs.length+' 場合計 '+num(lead.own)+'。'
 $('leaders').innerHTML=table(['策略',metric,'對 V10','對 V18.C','勝 V10','勝 V18.C','雙勝','同局 V10','同局 V18.C'],ranking.map(({v,rs,own,ten,attacker,wins,delta,diff,first})=>[
   caseLink(source(rs),t,name(v)),'<span class="progress" style="--w:'+pct(own,lead.own||1)+'">'+num(own)+'</span>',
   signed(delta),signed(diff),...[...wins,first].map(x=>x+' / '+rs.length),num(ten),num(attacker)
 ]))
 const seeds=uniq(ranking.flatMap(x=>x.rs.map(r=>r.seed))).sort((a,b)=>previous[a]-previous[b])
 $('byMap').innerHTML=table(['策略',...seeds.map(s=>s+'　相對最高對手')],ranking.map(({v,rs})=>{
   return [name(v),...seeds.map(s=>{
     const r=rs.find(q=>q.seed===s)
     if(!r)return '—'
     const [a,b,c]=race(r,k,t)
     return caseLink(r,t,(b>=c?'V10':'V18.C')+'　'+signed(a-Math.max(b,c)))
   })]
 }))
 evolution(ranking,k,metric)
}
function groupScore(){
 $('groups').innerHTML=variants.map(groupBtn).join('')
 $('basis').textContent=name(current.variant)+'　'+description[current.variant]
 $('seat').textContent='主房 '+seat(who(current))
 const ids=variants.filter(v=>v!==current.variant&&selected(v))
 const last=$('compare').value
 const preferred=ids.includes(last)?last:ids.includes('I1')?'I1':ids[0]
 $('compare').innerHTML=ids.map(v=>opts(v,name(v))).join('')
 $('compare').disabled=!ids.length
 if(preferred)$('compare').value=preferred
 leaderboard()
}
function evolution(ranking,k,metric){
 const id=$('baseline').value,base=id.startsWith('V')?'同局 '+id:'同席 '+id,cumulative=$('cumulative').checked
 const ends=rounds[0].splits.map(s=>s.tick)
 const samples=ranking.map(({v,rs})=>{
   const row=rs.find(q=>q.seed===current.seed)||rs[0]
   const at=t=>sum(rs,r=>outcome(r,k,t)-(id.startsWith('V')?outcome(r,k,t,id):outcome(selected(id,r),k,t)))
   if(!id.startsWith('V')&&!rs.every(r=>selected(id,r)))return {v,row,diffs:[]}
   const diffs=ends.map((t,j)=>{
     const start=cumulative?0:ends[j-1]||0
     const gap=at(t)-(start?at(start):0)
     return {t,gap,rate:gap/(t-start)}
   })
   return {v,row,diffs}
 })
 const max=Math.max(1,...samples.flatMap(s=>s.diffs.map(d=>Math.abs(d.rate))))
 $('splitLabel').textContent=metric+' 減 '+base+'，'+(cumulative?'從開局計至各時間點':'只計該段增量')+'。各列依上表排序。'
 $('splits').innerHTML=table(['策略',...ends.map(t=>tick(t))],samples.map(({v,row,diffs})=>[v,...ends.map((t,j)=>{
   const d=diffs[j]
   if(!d)return '—'
   const rgb=d.gap>0?'121,230,191':'255,145,125'
   return '<button data-case="'+rounds.indexOf(row)+'" data-t="'+t+'" style="background:rgba('+rgb+','+(.48*Math.abs(d.rate)/max)+')">'+signed(d.gap)+'</button>'
 })]))
}
function paired(){
 const chosen=$('pilotSeed').value
 const rows=sample('I1').filter(r=>(chosen==='all'||r.seed===+chosen)&&selected('P',r)&&selected('C',r))
 $('pilot').hidden=!rows.length
 if(!rows.length)return
 const diff=(v,s)=>sum(rows,r=>final(selected(v,r),s)-final(r,s))
 const totals=['P','C'].map(v=>{
   const values=sides.map(s=>diff(v,s))
   const [own,v10,aggr]=values
   const orders=rows.map(r=>book(selected(v,r)))
   const spend=sum(orders,q=>q.raidCost+q.truckCost)
   const count=sum(orders,q=>q.raidCount+q.truckCount)
   return {v,own,count,spend,changes:[own,v10,aggr,own-v10,own-aggr]}
 })
 const [p,c]=totals
 const margin=p.own-c.own
 const better=margin>0?'追兵 P':margin<0?'外車 C':'平手'
 const compare=margin?better+' 比另一組多 '+num(Math.abs(margin)):'P 與 C 平手'
 const vsPass=Math.max(p.own,c.own)<=0?'兩種採購都沒有贏過維持 I1。':''
 $('pilotLead').innerHTML=rows.length+' 張圖的終局總值合計，<b class="mint">'+compare+'</b>。'+vsPass+
   (p.count===rows.length&&c.count===rows.length?'':'部分對局未下單，以下依分組完整計入。')
 const bars=[['自身總值變化',0],['對 V10 分差改善',3],['對 V18.C 分差改善',4]]
 const max=Math.max(1,...totals.flatMap(x=>bars.map(([,k])=>Math.abs(x.changes[k]))))
 $('pilotCharts').innerHTML=bars.map(([s,k])=>'<div class="plot"><small>'+s+'</small>'+totals.map(x=>{
   const a=x.changes[k],w=50*Math.abs(a)/max,l=a<0?50-w:50
   return '<div><span>'+x.v+'</span><div class="zero"><i style="left:'+l+'%;width:'+w+'%;background:'+(a<0?'#ff917d':'#79e6bf')+'"></i></div>'+signed(a)+'</div>'
 }).join('')+'</div>').join('')
 $('pilotRows').innerHTML=table(['採購','成功下單','孵化支出','我方變化','V10 變化','V18.C 變化','對 V10 改善','對 V18.C 改善'],totals.map(x=>[
   name(x.v),x.count+' / '+rows.length,num(x.spend),...x.changes.map((v,i)=>signed(v,i===1||i===2?-1:1))
 ]))
 const bills=[],checks=[]
 for(const r of rows){
   const p=selected('P',r),c=selected('C',r),b=book(c)
   const purchase=(x,tag)=>x.orders.find(o=>o.tag===tag)?.tick
   const pc=purchase(p,'raid'),cc=purchase(c,'truck')
   const strikes=p.account.combat[slot(p)][slot(p,'V10')].damage
   bills.push([caseLink(r,20000,r.seed+' · I1 ↗'),caseLink(p,snap(pc),'P '+tick(pc)),caseLink(c,snap(cc),'C '+tick(cc)),
     num(strikes),num(b.truckReturned),num(b.truckDelivered),signed(b.truckDelivered-b.truckCost),
     signed(final(p)-final(r)),signed(final(c)-final(r)),signed(final(p)-final(c))])
   for(const x of [p,c]){
     const q=x.precheck
     checks.push([x.seed+' · '+x.variant,q?caseLink(x,q.until,tick(q.until)):'—',...[q?.own,q?.v10,q?.attacker].map(n=>n==null?'—':signed(n))])
   }
 }
 $('pilotBills').innerHTML=table(['對照','首筆追兵','首筆外車','P 對 V10 傷害','C 車淨回運','C 車交貨下限','交貨減車價','P − I1 總值','C − I1 總值','P − C 總值'],bills)
 $('checks').innerHTML=table(['對局','核對時間','我方差額','V10 差額','V18.C 差額'],checks)
}
function battle(account,r){
 const result=[]
 for(const a of sides)for(const b of sides)if(a!==b){
   const c=account.combat[slot(r,a)][slot(r,b)]
   if(c.strikes)result.push([a,b,c])
 }
 return result.sort((a,b)=>a[2].first-b[2].first)
}
const tag=(r,v)=>v==='V21.A'?r.variant:v
const battleCols=['攻擊方向','首次','攻擊','含反擊','傷害紀錄','HP 損失','同刻消失','達致命量','死亡事件']
const strikes=(r,[a,b,c],link)=>[tag(r,a)+' → '+tag(r,b),link(c.first),...[c.strikes,c.counters,c.damage,c.hpLoss,c.removed,c.lethal,c.deathEvents].map(num)]
function combats(){
 const scope=$('combatSeed').value
 const filter=r=>scope==='all'||r.seed===+scope
 const summary=[]
 for(const v of variants){
   const rs=sample(v).filter(filter)
   if(!rs.length)continue
   const cost=k=>sum(rs,r=>book(r)[k])
   const hit=(s,q)=>sum(rs,r=>r.account.combat[slot(r,s)][slot(r,q)].damage)
   summary.push([name(v),num(cost('raidCost')),num(cost('escortCost')),num(sum(rs,r=>orderCost(r,'recon'))),
     num(cost('truckCost')),num(sum(rs,r=>book(r,'V18.C').raidCost)),
     num(hit('V21.A','V10')),num(hit('V21.A','V18.C')),num(hit('V18.C','V21.A')),num(hit('V18.C','V10'))])
 }
 $('combatTotals').innerHTML=table(['策略','追擊費','護航費','偵察費','加購車費','V18.C 兵費','攻 V10','攻 V18.C','V18.C 攻我','V18.C 攻 V10'],summary)
 const rows=[],snapshots=[]
 for(const r of sample($('combatCase').value).filter(filter)){
   const z=disabled.find(d=>d.variant===r.variant&&d.seed===r.seed&&d.i===r.i)
   if(z)for(const side of sides){
     const s=z.sides[slot(r,side)]
     snapshots.push([r.seed+' · '+tick(z.tick),tag(r,side),...[s.economic,s.injured,s.disabled,s.moveOnly,s.critical,s.remaining].map(num)])
   }
   const events=battle(r.account,r)
   for(const item of events)rows.push([r.seed,...strikes(r,item,t=>caseLink(r,snap(t),tick(t)+' ↗'))])
   if(!events.length)rows.push([r.seed,'未接敵',...Array(8).fill('—')])
 }
 $('snapshotRows').innerHTML=snapshots.length?table(['抽樣時間','玩家','經濟單位','其中受傷','失能','僅 MOVE','受傷且 ≤90 HP','失能剩餘壽命合計'],snapshots):'<p class="empty">本組缺少可用存檔。</p>'
 $('combatRows').innerHTML=table(['地圖',...battleCols],rows)
}
const reasons={
 baseline:'照常排程，沒有額外採購',opening:'還未到派兵時間',wave:'等待下一波可派兵時段',
 'paired-done':'單次採購已完成，後續沿用 I1',line:'等待有礦工的外採線',
 flow:'預估貨量未達 390，暫不追擊',busy:'Spawn 正在孵化其他單位',energy:'可用能源不足，延後孵化',
 rejected:'本次孵化未成功',raid:'已排入追兵工單',escort:'已排入護航工單',recon:'已排入偵察工單',truck:'已排入外礦車工單'
}
function missions(){
 const d=frame.switchI,book=frame.account
 const us=book.sides[tracked()]
 const enemy=book.sides[slot(current,'V18.C')]
 const survey=['I3','I4'].includes(current.variant)
 $('snapshot').textContent=tick(frame.tick)+' · 採樣間隔 50 tick'
 $('raidFrame').textContent='第三家累計派出 '+enemy.raidCount+' 隻追兵。我方追擊 '+us.raidCount+' 隻、護航 '+us.escortCount+' 隻。'
 $('raidFrame').hidden=false
 const last=d.orders.at(-1)
 const note=survey?'過去 600 tick，取單一中立房內同一對手載貨車的最高觀測總量，乘二估算 1,200 tick 的貨量。重複見到的連續載貨會被過濾，未見到也可能是視野不足。':''
 const active=d.target||d.active
 const fees=sum(d.orders,o=>o.cost)
 $('mission').innerHTML='<div class="top"><strong>'+reasons[d.reason]+'</strong>'+
   (active?roomButton(active):'')+'</div>'+
   (survey?'<p>可干擾貨量估算 '+num(d.seen)+' × 2 ＝ '+num(2*d.seen)+' / 390　威脅房 '+(d.threat||'無近期警報')+'</p>':'')+
   '<p>'+(last?'最近採購　'+jump(last.tick,tick(last.tick)+' '+names[last.tag])+'　'+num(last.cost)+' 能源 · '+last.target+(last.victim?' · 對 '+victim(current,last.victim):''):'尚無特殊工單')+'</p>'+
   stats([['我方累計特殊支出',fees],['我方造成傷害',outgoing(frame,tracked(),'damage')],['我方承受傷害',incoming(frame,tracked(),'damage')],['第三家兵費',enemy.raidCost]])+
   (current.variant==='C'?'<p>加購車已運回 '+num(us.truckReturned)+'，直接交貨下限 '+num(us.truckDelivered)+'。</p>':'')+
   (note?'<p class="note">'+note+'</p>':'')
 const events=battle(book,current)
 $('battleNow').innerHTML=events.length?table(battleCols,events.map(e=>strikes(current,e,t=>jump(t,tick(t))))):'<p class="empty">尚未記錄到交火。</p>'
 $('orders').innerHTML=current.orders.length?table(['特殊工單','任務','成本','起始目的地','對象','快照狀態'],current.orders.map(o=>[
   jump(o.tick,tick(o.tick)),names[o.tag],num(o.cost),roomButton(o.target),victim(current,o.victim),o.tick<=frame.tick?'已下單':'稍後下單'
 ])):'<p class="empty">這一局未下特殊工單。</p>'
}
let disabled=[]
const reasoning={opening:'沿用開局排程',timer:'完成 6,000 tick，切換主房排程'}
function phaseTrack(){
 const switches=current.switches
 $('phaseTrack').innerHTML=switches.map((s,i)=>{
   const end=(switches[i+1]?.tick||current.n+1)-1
   const tag=s.phase+' '+tick(s.tick)+' – '+tick(end)
   return '<button data-jump="'+s.tick+'" class="phase'+s.phase+'" style="width:'+pct(end-s.tick+1,current.n)+'" title="'+tag+'" aria-label="'+tag+'"></button>'
 }).join('')+'<i id="pointer"></i>'
 $('changes').innerHTML='<small>決策起點</small>'+switches.map(s=>jump(s.tick,tick(s.tick)+' '+s.phase)).join('')
}
function phasePanel(){
 const s=frame.switchH,active=current.switches.findLast(a=>a.tick<=frame.tick)
 const summary='<b class="phase'+s.phase+'">'+s.phase+' 經濟</b><span>'+reasoning[active.reason]+'　·　自 '+tick(active.tick)+'</span>'
 $('phase').innerHTML=summary
 $('pointer').style.left=pct(frame.tick,current.n)
 $('assets').innerHTML=table(['玩家','持有能源','累計升級','單位殘值','完工建築','總值'],playersOf(current).map(p=>{
   const j=current.players.indexOf(p),s=frame.scores[j],a=assets(frame.ledger[j],s)
   return [label(p),num(a.cash),num(s.upgrades),num(a.units),num(a.buildings),num(a.value)]
 }))
}
const categories=[
 ['upgrade','升級','#75dfbd'],
 ['homeCars','主房車','#77b4f8'],
 ['remoteCars','外礦車','#bf9df2'],
 ['upgraderSpawn','造升級工','#ffd37f'],
 ['other','其他孵化','#e68e75'],
 ['infra','建修與塔','#8699ac']
]
function from(f,window,game=tri){
 const x=f.tick-window
 return !window||x<=0?null:game.frames[Math.floor(x/50)]
}
function budget(){
 const prior=from(frame,+$('period').value),t0=prior?.tick||0,count=frame.tick-t0
 $('interval').textContent=tick(t0+1)+' – '+tick(frame.tick)+'　·　'+num(count)+' tick'
 const spending=[],work=[],spawn=[],bars=[]
 for(const p of playersOf(current)){
   const i=current.players.indexOf(p)
   const a=frame.cost[i],b=prior?.cost[i]
   const amount=k=>a[k]-(b?.[k]??0)
   const delta=Object.fromEntries(categories.map(([k])=>[k,amount(k)]))
   delta.other=amount('spawn')-amount('cars')-amount('upgraderSpawn')
   delta.infra=amount('build')+amount('repair')+amount('tower')
   const total=sum(categories,([k])=>delta[k])
   const badge='<b style="color:'+ink(i)+'">'+label(p)+'</b>'
   const stripe=categories.map(([k,key,c])=>'<i style="width:'+(total?100*delta[k]/total:0)+'%;background:'+c+'" title="'+key+' '+num(delta[k])+' · '+pct(delta[k],total)+'"></i>').join('')
   bars.push('<div class="stack-row">'+badge+'<div class="track">'+stripe+'</div><b>'+num(total)+'</b></div>')
   spending.push([badge,...categories.map(([k])=>num(delta[k])),num(total),pct(delta.upgrade,total)])
   const cap=amount('workTicks'),used=amount('usedWork')
   const points=frame.scores[i].upgrades-(prior?.scores[i].upgrades??0)
   work.push([badge,num(cap/count),num(used/count),pct(used,cap),pct(amount('emptyWork'),cap),pct(amount('rangeWork'),cap),num(points),num(points-used),pct(points-used,points),num(points/count)])
   const bundle=(cash,n)=>num(amount(cash))+' / '+num(amount(n))
   spawn.push([badge,bundle('homeCars','homeCarCount'),bundle('remoteCars','remoteCarCount'),bundle('upgraderSpawn','upgraderCount'),num(delta.other),num(amount('spawn')),pct(delta.homeCars,amount('spawn'))])
 }
 $('stack').innerHTML=bars.join('')
 $('peer').hidden=!peer
 if(peer){
   const i=tracked(),f=peer.frames[Math.floor(frame.tick/50)],p=from(f,+$('period').value,peer)
   const amount=(end,begin,k,field='cost')=>end[field][i][k]-(begin?.[field][i][k]??0)
   const diff=(k,field)=>amount(frame,prior,k,field)-amount(f,p,k,field)
   const cost=k=>{const n=diff(k);return (n>0?'+':'')+num(n)}
   const other=counterpart(current)
   $('peer').innerHTML=table(['同席、同區間','升級點','有效 WORK','孵化費','主房車費','升級工費','淨回運'],[[
     overlayTag(current)+' − '+overlayTag(other),signed(diff('upgrades','scores')),signed(diff('usedWork')/count),cost('spawn'),cost('homeCars'),cost('upgraderSpawn'),signed(diff('returned','scores'))
   ]])
 }
 $('spending').innerHTML=table(['玩家',...categories.map(c=>c[1]),'合計','升級占比'],spending)
 $('work').innerHTML=table(['玩家','名義 WORK','有效 WORK','利用率','空手','三格內','升級點','非專職升級點','非專職占比','點 / tick'],work)
 $('spawn').innerHTML=table(['玩家','主房車費用 / 數量','外礦車費用 / 數量','升級工費用 / 數量','其他孵化','孵化合計','主房車占比'],spawn)
}
const loaded=new Map()
async function read(meta){
 if(loaded.has(meta.file))return loaded.get(meta.file)
 const resp=await fetch(meta.file)
 if(!resp.ok)throw Error('HTTP '+resp.status)
 const buf=await resp.arrayBuffer()
 const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buf))].map(n=>n.toString(16).padStart(2,'0')).join('')
 if(digest!==meta.sha)throw Error('回放校驗失敗')
 const json=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
 if(loaded.size>=3)loaded.delete(loaded.keys().next().value)
 loaded.set(meta.file,json)
 return json
}
const tiles=new Map()
function floor(t){
 if(tiles.has(t))return tiles.get(t)
 const el=document.createElement('canvas');el.width=el.height=800
 const c=el.getContext('2d')
 c.fillStyle='#192f3c';c.fillRect(0,0,800,800)
 for(let k=0;k<2500;k++){
   const v=Number(t[k])
   c.fillStyle=v&1?'#09131c':v&2?'#394933':'#1d3542'
   c.fillRect(k%50*16,Math.floor(k/50)*16,v&1?16:15,v&1?16:15)
 }
 if(tiles.size>=20)tiles.delete(tiles.keys().next().value)
 tiles.set(t,el)
 return el
}
const ink=i=>colors[current.players[i]?.version]||'#d4e0e8'
function drawMap(){
 const el=$('world'),c=el.getContext('2d'),w=el.width,focus=+$('zoom').value
 const all=focus===-1,unit=(all?w/3-5:w)/50
 el.style.cursor=all?'zoom-in':'zoom-out'
 c.resetTransform();c.clearRect(0,0,w,w)
 function dot(x,y,r,col,line='#0a1018',width=.1){
   c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=col;c.fill();c.lineWidth=width;c.strokeStyle=line;c.stroke()
 }
 tri.rooms.forEach((room,i)=>{
   if(!all&&i!==focus)return
   c.setTransform(unit,0,0,unit,all?i%3*w/3+2:0,all?Math.floor(i/3)*w/3+2:0)
   c.drawImage(floor(tri.terrain[i]),0,0,50,50)
   c.translate(.5,.5)
   const owner=current.players.findIndex(p=>p.room===i)
   const selected=frame.choice?.target===room
   if(all&&owner<0&&!selected&&!frame.creeps.some(c=>c[1]===i)){
     c.fillStyle='#070d16a0';c.fillRect(-.5,-.5,50,50)
   }
   if(tri.controllers[i]){
     c.save();c.translate(...tri.controllers[i]);c.rotate(Math.PI/4);c.fillStyle='#d3aeff';c.fillRect(-.57,-.57,1.14,1.14);c.restore()
   }
   for(const [x,y] of tri.coords[i]){
     const gradient=c.createRadialGradient(x,y,.5,x,y,3)
     gradient.addColorStop(0,'#ffb52780');gradient.addColorStop(1,'#ffb52700')
     c.fillStyle=gradient;c.fillRect(x-3,y-3,6,6)
     c.fillStyle='#ffd066';c.fillRect(x-.54,y-.54,1.08,1.08)
   }
   for(const [j,x,y,k,n] of frame.structures){
     if(j!==i)continue
     if(k==='road'){c.fillStyle='#acb8bc';c.fillRect(x-.4,y-.4,.8,.8)}
     else if(k==='constructionSite'){c.strokeStyle=ink(n);c.lineWidth=.1;c.strokeRect(x-.4,y-.4,.8,.8)}
     else dot(x,y,.39,'#182130',ink(n))
   }
   if(owner>=0){
     const [x,y]=current.players[owner].spawn
     dot(x,y,1,'#0b1624',ink(owner),.25);dot(x,y,.52,ink(owner))
   }
   for(const [n,j,x,y,role,cargo,duty,tag] of frame.creeps){
     if(j!==i)continue
     dot(x,y,all?.68:.43,ink(n))
     if(cargo&&!all)dot(x,y,.18,'#fff8e3',ink(n),.02)
     if(role==='raider'){
       c.beginPath();c.arc(x,y,all?1.35:.75,0,Math.PI*2)
       c.strokeStyle='#ff786d';c.lineWidth=all?.52:.22;c.stroke()
     }
     if(role==='escort'||role==='recon'||tag==='truck'){
       const q=all?1.27:.71
       c.strokeStyle=role==='escort'?'#6de4ff':role==='recon'?'#ffd066':'#fff'
       c.lineWidth=all?.43:.21
       if(role==='recon'){
         c.beginPath();c.moveTo(x-q,y);c.lineTo(x+q,y);c.moveTo(x,y-q);c.lineTo(x,y+q);c.stroke()
       }else c.strokeRect(x-q,y-q,q*2,q*2)
     }
     if(duty){
       c.beginPath();c.arc(x,y,all?1.15:.69,0,Math.PI*2)
       c.strokeStyle=duty==='evacuate'?'#ffc574':'#d9aeff';c.lineWidth=all?.4:.18;c.stroke()
     }

   }
   if(selected){
     c.strokeStyle='#79e6bf';c.lineWidth=all?.52:.26;c.strokeRect(-.17,-.17,49.34,49.34)
   }
   if(all){
     const tag=owner>=0?room+' · '+(current.players[owner].version==='V21.A'?homeTag(current):current.players[owner].version):selected?room+' · 目標':room
     c.font='bold 2.8px system-ui';c.lineWidth=.6;c.strokeStyle='#08111d';c.strokeText(tag,1,2.75)
     c.fillStyle=selected?'#79e6bf':ink(owner);c.fillText(tag,1,2.75)
   }
 })
}
function trend(){
 const el=$('trend'),c=el.getContext('2d'),w=el.width,h=el.height,k=$('metric').value
 const value=(f,i,game)=>{
    const s=f.scores[i]
    if(['value','cash','units','buildings'].includes(k))return assets(f.ledger[i],s)[k]
    if(k==='military')return f.account.sides[i].raidCost+f.account.sides[i].escortCost
    if(k==='damage')return outgoing(f,i,'damage')
    if(k==='hurt')return incoming(f,i,'damage')
    if(k==='helpers')return s.upgrades-f.cost[i].usedWork
    if(k==='home')return s.harvest-s.remoteHarvest
    if(k.startsWith('cost.'))return f.cost[i][k.slice(5)]
    if(['rate','capacity','used','usage'].includes(k)){
      const prev=from(f,500,game),dt=f.tick-(prev?.tick||0)
      const change=key=>f.cost[i][key]-(prev?.cost[i][key]??0)
      if(k==='rate')return (s.upgrades-(prev?.scores[i].upgrades||0))/dt
      if(k==='capacity')return change('workTicks')/dt
      if(k==='used')return change('usedWork')/dt
      return change('workTicks')?100*change('usedWork')/change('workTicks'):0
    }
    if(k.startsWith('flow.'))return f.flow?.[i]?.[k.slice(5)]||0
    return s[k]||0
 }
 const frames=tri.frames,showPeer=peer&&$('overlay').checked
 const us=tracked()
 const extra=showPeer?peer.frames.slice(0,frames.length):[]
 const peak=Math.max(1,...frames.flatMap(f=>f.scores.map((s,i)=>value(f,i,tri))),...extra.map(f=>value(f,us,peer)))
 const x=t=>13+(w-26)*t/current.n,y=v=>h-14-(h-36)*v/peak
 c.clearRect(0,0,w,h)
 c.lineWidth=2;c.strokeStyle='#2f4657'
 for(const t of [0,.5,1]){
   c.beginPath();c.moveTo(13,y(peak*t));c.lineTo(w-13,y(peak*t));c.stroke()
 }
 c.font='26px system-ui';c.fillStyle='#b8c9d6';c.fillText(num(peak),18,50)
 current.players.forEach((p,i)=>{
   c.strokeStyle=ink(i);c.lineWidth=4;c.beginPath()
   for(const f of frames)c.lineTo(x(f.tick),y(value(f,i,tri)))
   c.stroke()
 })
 if(showPeer){
   c.strokeStyle='#d3aeff';c.lineWidth=4;c.setLineDash([10,8]);c.beginPath()
   for(const f of extra)c.lineTo(x(f.tick),y(value(f,us,peer)))
   c.stroke();c.setLineDash([])
 }
 for(const s of current.switches.slice(1)){
   c.strokeStyle='#ffc574aa';c.lineWidth=2;c.beginPath();c.moveTo(x(s.tick),0);c.lineTo(x(s.tick),h);c.stroke()
 }
 c.strokeStyle='#fff9';c.lineWidth=2;c.beginPath();c.moveTo(x(time),0);c.lineTo(x(time),h);c.stroke()
}

const why={baseline:'等待礦線評估',explore:'仍在偵察，暫無可投資的礦線',income:'依預期收益維持目前目標',contest:'對手已採礦，優先爭取還能採到的能源',protect:'保留原線，暫不轉投其他礦區',redirect:'其他礦線的預估優勢超過轉線成本',cooldown:'剛投入新礦線，持續觀測回運',recall:'暫停外採並召回外勤'}
const stats=arr=>'<div class="stats">'+arr.map(([key,v])=>'<div><small>'+key+'</small><strong>'+num(v)+'</strong></div>').join('')+'</div>'
const roomButton=room=>'<button data-room="'+tri.rooms.indexOf(room)+'">'+room+' ↗</button>'
const tones=['#92e4c8','#8ab9f9','#fcb76f','#b999f9','#99cf73','#dfa8bd','#86c8ce','#ff9977','#f5e9a5']
const targetColor=name=>tones[tri.rooms.indexOf(name)]||'#344150'
function historyBar(){
 drawBand('history',f=>targetColor(f.choice?.target))
}
function drawBand(canvas,color){
 const el=$(canvas),c=el.getContext('2d'),w=el.width
 const x=t=>Math.round(t*w/current.n)
 c.clearRect(0,0,w,el.height)
 tri.frames.forEach((f,i)=>{
   c.fillStyle=color(f)
   c.fillRect(x(f.tick),0,Math.max(1,x(tri.frames[i+1]?.tick||current.n)-x(f.tick)),el.height)
 })
 c.fillStyle='#06101a';c.fillRect(x(time)-4,0,9,el.height)
 c.fillStyle='white';c.fillRect(x(time)-1,0,3,el.height)
}
function flowPanel(){
 const rows=playersOf(current).map(p=>{
   const i=current.players.indexOf(p)
   return {p,s:frame.scores[i],f:frame.flow?.[i]||{}}
 })
 const badge=p=>'<b style="color:'+colors[p.version]+'">'+label(p)+'</b>'
 const stages=rows.map(({p,s,f})=>[badge(p),num(s.remoteHarvest),num(f.transit),num(s.returned),num(f.delivered),num(f.ground),num(f.decay),num(f.taken),num(f.poached),pct(f.cargoTicks,f.capacityTicks)])
 $('flowTick').textContent=tick(frame.tick)+'　·　全場，不隨地圖縮放'
 $('flow').innerHTML=table(['玩家','外採','在途','淨回運','交貨下限','地堆','衰減','被撿','撿對手','外房實載率'],stages)
 $('balance').innerHTML=table(['玩家','外採','總出境','總入境','在途','餘額','外房消耗','撿取估值','卸地或溢出估值'],rows.map(({p,f})=>[badge(p),...['harvested','outbound','inbound','transit','residual','spent','picked','dropped'].map(k=>num(f[k]))]))
}
function decision(){
 const d=frame.choice||{},fleet=frame.fleetD||[]
 const rows=(d.options||[]).map(o=>[roomButton(o.name)+(o.name===d.target?' <b class="mint">採用</b>':''),num(o.score),num(o.steps),num(o.remaining),num(o.pressure),num(o.denial),num(o.net),num(o.rate),num(o.age)])
 $('candidates').innerHTML=rows.length?table(['候選房','總分','步數','剩餘能源','對手採收','競爭加分','預估淨回報','實卸 / tick','情報距今'],rows):'<p class="empty">這張快照沒有可評分的候選礦線。</p>'
 const cost=d.toll>0?stats([['換線增益',d.gain],['換線門檻',d.toll]]):''
 const home=who(current)
 const us=current.players.indexOf(home)
 const trucks=frame.creeps.filter(c=>c[0]===us&&c[4]==='rc')
 const cargo=trucks.reduce((sum,c)=>sum+c[5],0)
 const fleetStats=fleet.map((f,j)=>{
   const pct=f.goal?Math.round(f.capacity/f.goal*100):0
   return '<div class="line"><div class="top"><b>礦線 '+(j+1)+(f.contested?' · 附近有對手':'')+'</b><small>有效運力 '+num(f.capacity)+' / 目標 '+num(f.goal)+'</small></div>'+
    '<div class="bar"><i class="'+(pct<100?'short':'')+'" style="width:'+Math.min(100,pct)+'%"></i></div>'+
    '<small>礦工 '+num(f.miners)+'　車 '+num(f.trucks)+'　載貨 '+num(f.cargo)+'　地堆 '+num(f.ground)+'　往返估計 '+num(f.cycle)+' tick</small></div>'
 }).join('')
 $('decision').innerHTML='<div class="'+(d.target?'spot':'')+'"><div class="top"><h3>換線判斷</h3>'+(d.target?roomButton(d.target):'<small>偵察中</small>')+'</div>'+
   '<p>'+(why[d.reason]||'等待礦線觀測')+'。</p>'+
   stats([['本場換房',frame.scores[us].switches],['對手採收',d.pressure],['剩餘能源',d.target?d.remaining:null],['實卸 / tick',d.target?d.rate:null]])+cost+
   '<p class="note">'+'換線計入重派時間和既有礦線價值。選房後 1,400 tick 內優先維持原線。'+'</p></div>'+
   '<div><div class="top"><h3>外採車隊</h3>'+roomButton(seat(home))+'</div>'+
   (fleetStats?fleetStats:stats([['外採車',trucks.length],['載貨',cargo],['主房以外',trucks.filter(c=>c[1]!==home.room).length]]))+
   '<p class="note">'+'有效運力只算剩餘壽命足夠的車。目標依產量、往返時間、積貨和附近對手估算。'+'</p></div>'
 flowPanel()
}

const roles={raider:'追兵',u:'升級工',m:'礦工',c:'運輸車',w:'彈性工',b:'建築工',d:'鋪路工',scout:'偵察兵',rv:'預約員',rc:'外礦車',rm:'外礦工'}
const alloc={idle:'沒有新增孵化',rebuild:'主房基本人力優先',home:'優先主房訂單',remote:'外礦先孵化',payback:'加車回本不足或缺觀測',reserve:'保全主房生產',wait:'等待能源'}
const riskWhy={unknown:'撤退時間不明',loaded:'已有回運任務或滿載',expiry:'即將到期',lethal:'估計傷害足以致命',fire:'高火力敵人逼近',cost:'預估損失超過收益',protect:'優先保住貨物',yield:'仍有生產機會'}
const riskAct={work:'繼續工作',return:'帶貨回家',evacuate:'撤離'}
function tactical(){
 const host=$('orchestrator')
 host.hidden=frame.switchH.phase==='E'&&!frame.risk
 if(host.hidden)return
 const home=frame.home||{},flex=home.flex,s=home.supply,b=frame.budget,r=frame.risk,q=r?.sample
 $('sampleTime').textContent=tick(frame.tick)+' · 每 50 tick 取樣'
 const role=v=>roles[v]||'—'
 const proposal=v=>v?role(v):'無'
 const allocation=b?.winner?'孵化'+role(b.winner)+'，花費 '+num(b.cost):alloc[b?.reason]||'本幀沒有新提案'
 const support=s?.priority?'保留一車補升級區':s?.risk?'預測缺糧，尚未指定優先車':'未指定優先車'
 const issue=home.fund===true?'加派判定通過':home.fund===false?'未達加派門檻':'此刻未記錄回本判定'
 const move=q?role(q.role)+' · '+riskAct[q.action]+'，'+(riskWhy[q.reason]||'按風險評估'):r?.power?'外礦有敵情，尚無個別估算':'沒有單位風險樣本'
 const card=(title,msg,measures,note,threat=false)=>'<article'+(threat?' class="warn"':'')+'><h4>'+title+'</h4><p>'+msg+'</p>'+stats(measures)+'<p class="note">'+note+'</p></article>'
 $('signals').innerHTML=
  (frame.switchH.phase==='E'?'':card('轉職與供給',support,[['轉升級礦工',flex?.miners],['轉升級建築工',flex?.builders],['彈性 WORK',flex?.work],['12 tick 缺口',s?.loss]],issue+(home.gain==null?'。':'，預估增量 '+num(home.gain)+'。'))+
  card('全局孵化',allocation,[['本次費用',b?.cost],['加車估值',b?.benefit],['加車費用',b?.charge]],
    b?'主房提案 '+proposal(b.home)+'，外礦提案 '+proposal(b.remote)+'。'+(b.winner?alloc[b.reason]+'。':'')+(b.charge!=null&&b.benefit==null?'近 600 tick 觀測不足。':''):'未記錄孵化排程。'))+
  card('外礦風險',move,[['留守',r?.work],['帶貨返家',r?.returning],['撤離',r?.evacuate],['暫緩出發',r?.hold]],
    q?'距離 '+num(q.distance)+' 格，持貨 '+num(q.cargo)+'。估計受傷 '+num(q.damage)+' / '+num(q.hits)+' HP，損失 '+num(q.loss)+'，收益 '+num(q.gain)+'。':'敵方可見近戰火力 '+num(r?.power)+'，重新派工 '+num(r?.resumed)+'。',!!q||!!r?.power)
}
function draw(){
 $('clock').textContent=tick(Math.floor(time))+' / '+num(current.n)
 $('slider').value=Math.floor(time)
 let lo=0,hi=tri.frames.length
 while(hi-lo>1){const m=(lo+hi)>>1;if(tri.frames[m].tick<=time)lo=m;else hi=m}
 trend();historyBar()
 if(playId&&frame===tri.frames[lo])return
 frame=tri.frames[lo]
 drawMap();decision();budget();phasePanel();tactical()
 missions()
 const zoom=+$('zoom').value
 $('ranking').innerHTML='<div class="top"><small>快照 '+tick(frame.tick)+'</small><small>'+(zoom<0?'各自主房':tri.rooms[zoom])+'</small></div>'+
  [who(current),who(current,'V10'),who(current,'V18.C')].map(p=>{
    const s=frame.scores[current.players.indexOf(p)]
    const q=zoom<0?p.room:zoom
    const field=frame.creeps.filter(c=>c[0]===current.players.indexOf(p)&&c[1]===q)
    const count=(a,b)=>field.filter(c=>c[4]===a||c[4]===b).length
    const a=assets(frame.ledger[current.players.indexOf(p)],s)
    const numbers=[['總值',a.value],['升級點',s.upgrades],['持有',a.cash],['單位殘值',a.units],['回運',s.returned]]
    return '<div class="side"><div class="top"><b style="color:'+colors[p.version]+'">'+label(p)+'</b><small>'+seat(p)+'　RCL '+s.rcl+'　'+(labels[s.mode]||'')+'</small></div>'+
     '<small>'+tri.rooms[q]+'　升級工 '+count('u','u')+'　彈性工 '+count('w','w')+'　礦工 '+count('m','rm')+'　運輸車 '+count('c','rc')+'</small><div class="numbers">'+numbers.map(([k,v])=>'<div><small>'+k+'</small><strong>'+num(v)+'</strong></div>').join('')+'</div></div>'
  }).join('')
}
function events(){
 phaseTrack()
 const r=current,s=who(r).milestones
 const c=r.decisions||tri.decisions
 $('counterDetails').hidden=!c
 $('counters').innerHTML=c?table(['彈性升級','保留送貨車','擋下加車','暫緩補升級工','孵化競爭','留守','帶貨返家','撤離'],[['flexTicks','protectedTicks','blockedCars','fundDenied','conflicts','riskWork','riskReturn','riskEvacuate'].map(k=>num(c[k]))]):''
 const orderTags={raid:'追擊',escort:'護航',recon:'偵察',truck:'加購車'}
 const names=uniq(tri.frames.map(f=>f.choice?.target||null))
 $('historyKey').innerHTML=names.map(n=>'<button data-room="'+tri.rooms.indexOf(n)+'"><span style="color:'+targetColor(n)+'">■</span> '+(n||'未設定')+'</button>').join('')
 const us=r.players.indexOf(who(r)),them=r.players.indexOf(who(r,'V10'))
 const first=f=>tri.frames.find(q=>f(q.scores[us],q.scores[them],q))?.tick
 const tags=[
   ['首次受擊',s.hit],
   ['首次出手',battle(current.account,r).find(e=>e[0]==='V21.A')?.[2].first],
   ...Object.keys(orderTags).map(tag=>['首筆'+orderTags[tag],r.orders.find(o=>o.tag===tag)?.tick]),
   ['RCL 3',s.rcl3],['RCL 4',s.rcl4],['RCL 5',s.rcl5],
   ['我方首採外礦',s.remote],['首次回運',s.firstReturn],
   ['首次風險取樣',first((a,b,f)=>f.risk?.sample)],
   ['帶貨回家',first((a,b,f)=>f.risk?.returning)],
   ['避險撤退',first((a,b,f)=>f.risk?.evacuate)],
   ['孵化競爭',first((a,b,f)=>f.budget?.conflict)],
   ['首次彈性升級',first((a,b,f)=>f.home?.flex?.work>0)],
   ['首次保留送貨車',first((a,b,f)=>f.home?.supply?.priority)],
   ['首批主房車',first((a,b,f)=>f.cost[us].homeCars>0)],
   ['首批升級工',first((a,b,f)=>f.cost[us].upgraderSpawn>0)],
   ['升級首次領先',first((a,b)=>a.upgrades>b.upgrades)],
   ['回運領先、升級落後',first((a,b)=>a.returned>b.returned&&a.upgrades<b.upgrades)]
 ].filter(a=>a[1]).sort((a,b)=>a[1]-b[1])
 const turns=(tri.events||[]).filter(e=>e.reason==='redirect')
 $('marks').innerHTML=jump(1,'開局')+tags.map(([k,v])=>jump(v,tick(v)+' '+k)).join('')+jump(r.n,'終局')
 $('turns').hidden=!turns.length
 $('turnList').innerHTML=table(['決策時間','前一快照','原目標','原線評分','下一快照','轉往','新線評分'],turns.map(e=>{
   const before=tri.frames.findLast(f=>f.tick<e.tick),after=tri.frames.find(f=>f.tick>=e.tick)
   const score=after?.choice?.options?.find(o=>o.name===e.target)?.score
   return [tick(e.tick),jump(before.tick,tick(before.tick)),before.choice?.target||'—',num(before.choice?.score),jump(after.tick,tick(after.tick)),e.target||'—',num(score)]
 }))
 const milestones=['cross','remote','firstReturn','rcl2','rcl3','rcl4','rcl5','reserve']
 $('timing').innerHTML=table(['本場里程碑','首次跨房','首次外採','首次回運','RCL 2','RCL 3','RCL 4','RCL 5','首次預約'],
 [who(r),who(r,'V10'),who(r,'V18.C')].map(p=>[label(p),...milestones.map(k=>p.milestones[k]?jump(p.milestones[k],tick(p.milestones[k])):'—')]))
 const row=tri.rooms.filter(n=>current.players.some(p=>p.stats.rooms?.[n]))
 $('bump').innerHTML=table(['採收房','我方外採','V10 外採','V18.C 外採'],row.map(n=>[roomButton(n),...[who(r),who(r,'V10'),who(r,'V18.C')].map(p=>num(p.stats.rooms?.[n]||0))]))+
   table(['同時出現','首次同房','同房 tick','三格內 tick','同房外採 tick','同礦採收 tick'],tri.pairs.map(p=>[label(r.players[p.a])+' × '+label(r.players[p.b]),tick(p.first),...[p.roomTicks,p.nearTicks,p.mineTicks,p.sameTicks].map(num)]))
}
function jumpTo(t){
 if(tri)seek((tri.frames.find(f=>f.tick>=t)||tri.frames.at(-1)).tick)
}

function pause(){
 if(playId)cancelAnimationFrame(playId)
 playId=0
 $('play').textContent='播放'
}
function seek(t){
 if(!tri)return
 pause()
 time=Math.min(Math.max(Math.round(t)||1,1),current.n)
 draw()
 history.replaceState(null,'','#'+[current.variant,current.seed,current.i,time,$('zoom').value].join('/'))
}
function toggle(){
 if(!tri)return
 if(playId){seek(time);return}
 if(time>=current.n)time=1
 $('play').textContent='暫停'
 let last=performance.now()
 function step(now){
   if(now-last>35){
     time=Math.min(current.n,time+Number($('speed').value)*Math.min(250,now-last)/1000)
     last=now;draw()
   }
   if(time>=current.n)seek(time);else playId=requestAnimationFrame(step)
 }
 playId=requestAnimationFrame(step)
}
function fail(e){
 document.body.setAttribute('aria-busy','false')
 $('error').textContent='回放載入失敗，請重新整理或改用新版瀏覽器。'+e.message
}
async function open(v,seed,i,t=10000,focus=-1){
 pause()
 const n=++token
 document.body.setAttribute('aria-busy','true')
 try{
   tri=peer=null
   $('error').textContent=''
   $('replay').style.opacity='.55'
   if(!variants.includes(v))v=variants.includes('I4')?'I4':variants[0]
   const rs=sample(v)
   if(!rs.some(r=>r.seed===Number(seed)))seed=rs.find(r=>r.seed===717435)?.seed||rs[0].seed
   const onMap=rs.filter(r=>r.seed===Number(seed))
   current=onMap.find(r=>r.i===Number(i))||onMap.find(original)||onMap[0]
   $('seed').innerHTML=uniq(rs.map(r=>r.seed)).map(q=>opts(q,q)).join('')
   $('seed').value=current.seed
   groupScore()
   const paired=counterpart(current)
   const [result,alternate]=await Promise.all([read(current),paired?read(paired):null])
   if(token!==n)return
   tri=result;peer=alternate
   $('overlayLabel').hidden=!peer
   $('overlayText').textContent=peer?'紫色虛線 · 同席 '+overlayTag(paired):''
   $('zoom').innerHTML=opts(-1,'九宮格')+tri.rooms.map((name,i)=>opts(i,name+(i===4?' 中央':' '))).join('')
   $('zoom').value=tri.rooms[focus]?focus:-1
   $('slider').max=current.n

   events();seek(t)
 }catch(e){if(n===token)fail(e)}
 finally{if(n===token){document.body.setAttribute('aria-busy','false');$('replay').style.opacity='1'}}
}
function start(d){
 rounds=[...d.rounds,...d.pilots].sort((a,b)=>previous[a.seed]-previous[b.seed])
 variants=Object.keys(groups).filter(v=>sample(v).length)
 disabled=d.disabled||[]
 $('disabled').hidden=!disabled.length
 if(!rounds.length)throw Error('沒有比賽資料')
 $('scope').innerHTML=opts('all','三圖合計')+uniq(rounds.map(r=>r.seed)).map(s=>opts(s,s)).join('')
 $('at').innerHTML=rounds[0].splits.map(f=>opts(f.tick,tick(f.tick))).join('')
 $('at').value=rounds[0].n
 $('at').onchange=$('scope').onchange=$('order').onchange=$('cumulative').onchange=$('baseline').onchange=leaderboard
 $('vs').onchange=leaderboard
 $('pilotSeed').innerHTML=$('combatSeed').innerHTML=$('scope').innerHTML
 $('combatCase').innerHTML=variants.map(v=>opts(v,name(v))).join('')
 if(variants.includes('I4'))$('combatCase').value='I4'
 $('combatCase').onchange=$('combatSeed').onchange=combats
 $('pilotSeed').onchange=paired
 headlines();combats();paired()
 $('seed').onchange=$('compare').onchange=()=>open(current.variant,$('seed').value,current.i,time,$('zoom').value)
 $('zoom').onchange=$('metric').onchange=()=>seek(time)
 $('legend').innerHTML=categories.map(([,key,c])=>'<span><i style="background:'+c+'"></i>'+key+'</span>').join('')
 $('period').onchange=()=>{if(tri)budget()}
 $('overlay').onchange=()=>{if(tri)trend()}
 $('play').onclick=toggle
 $('slider').oninput=()=>seek($('slider').value)
 $('world').onclick=e=>{
   if(!tri)return
   $('zoom').value=$('zoom').value==='-1'?Math.floor(3*e.offsetX/e.target.clientWidth)+3*Math.floor(3*e.offsetY/e.target.clientHeight):-1
   seek(time)
 }
 $('history').onclick=e=>seek(current.n*e.offsetX/e.target.clientWidth)
 $('trend').onclick=e=>seek((e.offsetX/e.target.clientWidth*900-13)/874*current.n)
 $('share').onclick=async()=>{
   if(!tri)return
   seek(time)
   try{await navigator.clipboard.writeText(location.href);$('share').textContent='已複製'}catch{$('share').textContent='請複製網址'}
   setTimeout(()=>$('share').textContent='複製連結',1800)
 }
 for(const b of document.querySelectorAll('[data-section]'))b.onclick=()=>$(b.dataset.section).scrollIntoView()
 $('back').onclick=e=>{e.preventDefault();$('replay').scrollIntoView()}
 document.addEventListener('keydown',e=>{
   if(!tri||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,select,textarea,[contenteditable]'))return
   if(e.code==='Space'&&!e.target.closest('a,button,summary')){
     e.preventDefault();if(!e.repeat)toggle()
   }
   if(['ArrowLeft','ArrowRight'].includes(e.key)){
     e.preventDefault()
     const step=e.shiftKey?500:50
     seek(e.key==='ArrowRight'?Math.floor(time/step)*step+step:Math.ceil(time/step)*step-step)
   }
 })
 document.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b)return
   const k=b.dataset
   if(k.v){
     const goUp=b.closest('#highlights')
     open(k.v,current.seed,current.i,time,$('zoom').value)
     if(goUp)$('groups').scrollIntoView()
   }
   if(k.case!=null){
     const r=rounds[Number(k.case)]
     open(r.variant,r.seed,r.i,k.t,-1)
     $('replay').scrollIntoView()
   }
   if(k.room!=null&&tri){
     $('zoom').value=k.room
     seek(time);$('replay').scrollIntoView()
   }
   if(k.jump&&tri){
     jumpTo(Number(k.jump))
     if(b.closest('table'))$('replay').scrollIntoView()
   }
 })
 const load=async()=>{
   const fields=location.hash.slice(1).split('/')
   const id=fields[0]
   await open(...fields)
   if(['results','pilot','combat','decisions','bridge','replay'].includes(id))$(id).scrollIntoView()
 }
 window.addEventListener('hashchange',load)
 load()
}
fetch('manifest.json').then(r=>r.json()).then(start).catch(fail)
