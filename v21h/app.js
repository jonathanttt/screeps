'use strict'
const $=id=>document.getElementById(id)
const num=n=>n==null?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:1})
const tick=t=>t?'T'+num(t):'—'
const opts=(k,s)=>'<option value="'+k+'">'+s+'</option>'
const table=(keys,rows)=>'<table><thead><tr>'+keys.map(k=>'<th scope="col">'+k+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(q=>'<td>'+q+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const groups={
 A2:'H2 遇襲',A8:'H8 遇襲',J:'WORK 門檻',H0:'全程 F',H1:'全程 E',H2:'6k 切 E',H3:'8k 切 E',H4:'10k 切 E',
 H5:'RCL 3',H6:'RCL 3 + 3k',H7:'動態單向',H8:'動態雙向'
}
const description={
 A2:'第三家雙線追擊。保留 H2 的 T6,001 切換。',A8:'第三家雙線追擊。保留 H8 的動態切換和避險機制。',
 J:'單圖診斷。保留 F，放寬合格礦工人數限制。',
 H0:'全程使用 F 的彈性人力與共用孵化預算。',
 H1:'全程使用 E 的主房預算與車隊分配。',
 H2:'完成 6,000 tick 後改用 E。',
 H3:'完成 8,000 tick 後改用 E。',
 H4:'完成 10,000 tick 後改用 E。',
 H5:'觀察到 RCL 3 後改用 E。',
 H6:'達 RCL 3 再發展 3,000 tick 後改用 E。',
 H7:'同一條礦線持續缺車，且新車預計能回本時，從 F 切到 E。',
 H8:'缺車時依回本條件切到 E，運力恢復後回到 F。兩階段都保留 F 的避險機制。'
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
const outcome=(r,metric='value',t=r.n,opponent=false)=>{
 const j=r.players.indexOf(who(r,opponent?'V10':'V21.A'))
 const point=t===r.n?null:r.splits.find(f=>f.tick===t)
 const l=point?point.ledger[j]:r.ledger[j],s=point?point.scores[j]:r.players[j].stats
 return metric==='value'?assets(l,s).value:s[metric]
}
const caseLink=(r,t,label)=>'<button data-case="'+rounds.indexOf(r)+'" data-t="'+t+'">'+label+'</button>'
function ranks(scope='all',k='value',t=20000){
 return variants.filter(v=>v.startsWith('H')).map(v=>{
   const rs=sample(v).filter(r=>scope==='all'||r.seed===+scope)
   if(!rs.length)return null
   const own=sum(rs,r=>outcome(r,k,t)),opp=sum(rs,r=>outcome(r,k,t,true))
   const diff=id=>rs.every(r=>selected(id,r))?signed(own-sum(rs,r=>outcome(selected(id,r),k,t))):'—'
   const wins=rs.filter(r=>outcome(r,k,t)>outcome(r,k,t,true)).length
   return {v,rs,own,wins,delta:own-opp,diff}
 }).filter(Boolean).sort((a,b)=>b.own-a.own)
}
function headlines(){
 const checked=rounds.filter(r=>r.prefix)
 const mismatched=checked.filter(r=>r.prefix.first!=null)
 $('prefixNote').textContent='各局從相同地形和位置獨立開局。'+checked.length+' 場 F 開局的切換實驗中，'+mismatched.length+' 場在首次切換前已有統計差異。小幅分差可能包含重跑波動。'
 $('prefixTable').innerHTML=table(['組別','地圖','首見差異','末次核對','候選總值差','V10 總值差','最大絕對差（候選）'],checked.map(r=>[r.variant,r.seed,r.prefix.first?tick(r.prefix.first):'未觀察到',tick(r.prefix.until),signed(r.prefix.own),signed(r.prefix.opponent),num(r.prefix.maxOwn)]))
 const ranking=ranks(),leader=ranking[0]
 const best=ranking.filter(x=>x.own===leader.own).map(x=>x.v).join('、')
 const dynamic=ranking.find(x=>['H7','H8'].includes(x.v))
 const fixed=ranking.find(x=>['H2','H3','H4'].includes(x.v))
 const complete=rounds.filter(r=>r.variant.startsWith('H')).length===27
 $('lead').innerHTML=complete?
  '三圖各跑九組，合計 <b>540,000 tick</b>。終局經濟總值最高的是 <b class="mint">'+best+'</b>。'+
  '動態組中 '+dynamic.v+' 總值'+(ranking.some(x=>['H7','H8'].includes(x.v)&&x!==dynamic&&x.own===dynamic.own)?'並列':'')+'最高，'+
  '在 '+dynamic.wins+' / 3 張圖領先同場 V10。':
  '預覽中，共載入 '+rounds.length+' 場。各組場次可能不同，請等待完整結果。'
 const card=(n,x)=>x?'<button data-v="'+x.v+'"><small>'+n+'　↗</small><strong>'+name(x.v)+'</strong><small>總值 '+num(x.own)+'　比 V10 '+signed(x.delta)+'</small></button>':''
 $('highlights').innerHTML=card('全程策略最高',ranking.find(x=>x.v==='H0'||x.v==='H1'))+
  card('固定時間最高',fixed)+card('動態切換最高',dynamic)
}
function bridgeTable(ranking,t){
 $('bridgeNote').textContent='沿用上方地圖和結算時間，累計至 '+tick(t)+'。每組對照自己同局的 V10。'
 $('bridgeRows').innerHTML=table(['策略','主採','外礦回運','孵化節省','建設節省','維修與塔節省','其餘','升級差','資產與庫存差','總值差'],ranking.map(({v,rs})=>{
   const totals=rs.reduce((out,r)=>{
     const f=r.splits.find(p=>p.tick===t)
     for(const [role,sign] of [['V21.A',1],['V10',-1]]){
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
 const bestGap=Math.max(...ranking.map(x=>x.delta))
 const nearest=ranking.filter(x=>x.delta===bestGap).map(x=>x.v).join('、')
 $('summary').innerHTML+=' 對同場 V10 的'+metric+'差額以 <b class="mint">'+nearest+'</b> 最高，為 '+signed(bestGap)+'。'
 const total=(rs,k)=>num(sum(rs,r=>outcome(r,k,t)))
 const extra=Object.entries({value:'總值',upgrades:'升級',returned:'回運'}).filter(([id])=>id!==k)
 $('leaders').innerHTML=table(['策略',metric,'比 V10','比 H0','比 H1','勝 V10','同局 V10',...extra.map(([,s])=>s),'外車成本'],ranking.map(({v,rs,own,wins,delta,diff})=>{
   const r=rs.find(q=>q.seed===current.seed)||rs[0]
   const fee=sum(rs,r=>(t===r.n?r:r.splits.find(f=>f.tick===t)).cost[r.players.indexOf(who(r))].remoteCars)
   return [caseLink(r,t,name(v)),'<span class="progress" style="--w:'+pct(own,lead.own||1)+'">'+num(own)+'</span>',signed(delta),diff('H0'),diff('H1'),wins+' / '+rs.length,num(own-delta),...extra.map(([id])=>total(rs,id)),num(fee)]
 }))
 evolution(ranking,k,metric)
 const seeds=uniq(ranking.flatMap(x=>x.rs.map(r=>r.seed))).sort((a,b)=>previous[a]-previous[b])
 $('perMap').innerHTML=table(['策略',...seeds.map(s=>s+'　比 V10'),...seeds.map(s=>s+'　首次切換')],ranking.map(({v,rs})=>{
   const matches=seeds.map(s=>rs.find(r=>r.seed===s))
   return [name(v),...matches.map(r=>r?caseLink(r,t,signed(outcome(r,k,t)-outcome(r,k,t,true))):'—'),...matches.map(r=>{
     if(!r)return '—'
     const changes=r.switches.filter(s=>s.tick>1&&s.tick<=t)
     return changes.length?caseLink(r,Math.ceil(changes[0].tick/50)*50,tick(changes[0].tick)+(changes.length>1?' · 共 '+changes.length+' 次':'')):'—'
   })]
 }))
}
function groupScore(){
 $('groups').innerHTML=variants.map(groupBtn).join('')
 $('basis').textContent=name(current.variant)+'　'+description[current.variant]+'　每場 20,000 tick，點組別可保留目前地圖與時間。'
 $('seat').textContent='主房 '+seat(who(current))
 const ids=variants.filter(v=>v!==current.variant&&selected(v)&&(v!=='J'||current.variant==='H0')&&(current.variant!=='J'||v==='H0'))
 const preferred=ids.includes($('compare').value)?$('compare').value:current.duel?'H'+current.variant[1]:ids[0]
 $('compare').innerHTML=ids.map(v=>opts(v,name(v))).join('')
 $('compare').disabled=!ids.length
 if(preferred)$('compare').value=preferred
 leaderboard()
}

function evolution(ranking,k,metric){
 const id=$('baseline').value,base=id==='V10'?'同局 V10':'同席 '+id,cumulative=$('cumulative').checked
 const ends=rounds[0].splits.map(s=>s.tick)
 const samples=ranking.map(({v,rs})=>{
   const row=rs.find(q=>q.seed===current.seed)||rs[0]
   const at=t=>sum(rs,r=>outcome(r,k,t)-(id==='V10'?outcome(r,k,t,true):outcome(selected(id,r),k,t)))
   if(id!=='V10'&&!rs.every(r=>selected(id,r)))return {v,row,diffs:[]}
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
const explanations={
 busy:'Spawn 正忙',miners:'主房礦工不足 3 隻',carriers:'主房運輸車不足 2 隻',
 upgraders:'主房缺升級工',payback:'回本不足或缺觀測',energy:'能源不足',path:'目標或視野不符',
 hold:'暫停外採或警戒',ready:'外採未就緒',otherOrder:'其他外採訂單',home:'主房訂單優先',
 added:'已孵化外礦車',wait:'其他等待'
}
function fleetReport(){
 const h=sample('H0').filter(r=>r.fleetSummary)
 $('fleet').hidden=$('toFleet').hidden=!h.length
 if(!h.length)return
 const window=$('fleetWindow').value
 const counts=h.map(r=>r.fleetSummary[window])
 const total=k=>sum(counts,c=>c[k])
 const short=total('short'),gate=total('gate'),work=total('fullWork'),sole=total('sole')
 const groups=Object.keys(explanations).map(k=>[k,sum(counts,c=>c.reasons[k]||0)]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1])
 $('fleetLead').innerHTML='H0 全程使用 F。'+h.length+' 場合計 '+num(total('ticks'))+' tick 中，<b>'+num(short)+' tick</b> 至少一條外礦線需要追加運力。'+(groups.length?'最常記錄到「<b class="gold">'+explanations[groups[0][0]]+'</b>」。':'')
 $('reasons').innerHTML=groups.map(([k,n])=>'<div class="measure"><span>'+explanations[k]+'</span><span class="bar"><i style="width:'+pct(n,short)+'"></i></span><span>'+num(n)+'　'+pct(n,short)+'</span></div>').join('')||'這段時間沒有符合條件的礦線。'
 $('gate').innerHTML='缺車時有 <b class="gold">'+num(gate)+' tick</b> 主房合格礦工不足 3 隻，其中 '+num(work)+' tick 仍有至少 10 個 WORK。兩隻大礦工即使有足夠部件，也可能過不了人數門檻。'
 $('gateNote').innerHTML='再排除 Spawn 忙碌、缺錢和主房競單等情況，且有一條線低於目標的 65%，剩下 <b>'+num(sole)+' tick</b> 指向礦工人數限制。這些 tick 可能屬於同一筆訂單，不能當成少造的車數。'
 $('fleetRows').innerHTML=table(['H0 回放','缺車 tick','人數未達','其中 WORK ≥ 10','嚴格篩選後','T10k 礦工 / WORK','T10k 運力 / 目標'],h.map((r,j)=>{
   const c=counts[j],a=r.fleetSummary.at10k
   return [caseLink(r,10000,r.seed+' ↗'),num(c.short),num(c.gate),num(c.fullWork),num(c.sole),num(a.m)+' / '+num(a.work),num(a.capacity)+' / '+num(a.goal)]
 }))
 $('fleetExplanation').textContent='缺車指至少一條有礦工的礦線，現有運力大於零但低於目標，且未滿 7 車。每 tick 依順序判定一個主要狀態，右側人數檢查可重疊。合格人數依前一刻主房單位、職業和估算剩餘壽命判定。主房達到 650 容量後，F 在 RCL 3 可用兩隻 5 WORK 礦工滿足兩礦。但外礦追加車與第二隻外礦工仍需至少三名合格主房礦工，導致提案在回本檢查前被擋。下方單圖 J 組另測放寬門檻的效果。'
}
const reasoning={
 workGate:'放寬礦工人數限制',baseline:'固定策略',opening:'開局等待條件',timer:'達指定時間',rcl3:'觀察到 RCL 3',
 'rcl3+3000':'RCL 3 已過 3,000 tick',payback:'連續 200 tick 缺車且估計可回本',recovered:'運力恢復或無活躍線已滿 350 tick'
}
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
 const diagnostics=s.load==null?'無有效運力資訊':'最低運力 '+num(s.load/10)+'%'
 const signals=diagnostics+'　最高預估回運 / 車價 '+num(s.gain)+' / '+num(s.price)
 const wait=s.phase==='F'?'缺車且可回本 '+num(s.low)+' / 200 tick':current.variant.endsWith('8')?'恢復 '+num(s.high)+' / 350 tick':'已切換'
 const dynamic=['H7','H8','A8'].includes(current.variant)
 $('phase').innerHTML=summary+(dynamic?'<small>'+signals+'　'+wait+'</small>':'')
 $('pointer').style.left=pct(frame.tick,current.n)
 const d=frame.fleetDecision
 $('blocker').hidden=!d
 if(d)$('blocker').innerHTML='<b>'+tick(frame.tick)+'　'+(d.short?explanations[d.reason]:d.add?'已孵化外礦車':'暫無符合追加條件的礦線')+'</b>　'+
  '主房合格礦工 '+num(d.m)+' 隻，合計 '+num(d.work)+' WORK。'+(d.sole?'這一刻有資金、無主房競單，但礦工人數未達門檻。':'')
 $('assets').innerHTML=table(['玩家','持有能源','累計升級','單位殘值','完工建築','總值'],playersOf(current).map(p=>{
   const j=current.players.indexOf(p),s=frame.scores[j],a=assets(frame.ledger[j],s)
   return [label(p),num(a.cash),num(s.upgrades),num(a.units),num(a.buildings),num(a.value)]
 }))
}

function planner(d){
 $('planner').hidden=!d
 if(!d)return
 const labels={fixed:'固定時間或不切換',stage:'RCL 觸發',dynamic:'動態觸發',all:'任選九組'}
 $('folds').innerHTML=table(['候選範圍','全圖最佳','全圖差額',...d.seeds.map(String),'留一圖合計','勝 V10'],Object.entries(labels).map(([k,title])=>{
   const a=d.groups[k]
   return [title,a.winner,signed(a.gap),...d.seeds.map(s=>{
     const f=a.folds.find(x=>x.seed===s)
     return caseLink(sample(f.variant).find(r=>r.seed===s),20000,f.variant+'　'+signed(f.gap))
   }),signed(a.cvGap),num(a.cvWins)+' / 3']
 }))
 const best=d.oracle
 $('oracle').innerHTML='若先看完每張圖的結果再挑選，最佳組合為 '+best.picks.map(p=>p.seed+' 用 '+p.variant).join('、')+'。合計對 V10 '+signed(best.gap)+'，贏 '+num(best.wins)+' / 3 場。這是九組在已知三圖的事後上限。'
}

function raidReport(){
 const data=rounds.filter(r=>r.duel)
 $('raids').hidden=!data.length
 if(!data.length)return
 const rows=[],summary=[],line=[],army=[]
 for(const v of ['A2','A8']){
   const batch=sample(v)
   if(!batch.length)continue
   const base='H'+v[1]
   let totals=[0,0],loss=[0,0],hurt=[0,0],wins=0
   for(const r of batch){
     const ref=selected(base,r)
     const team=[who(r),who(r,'V10')]
     const points=team.map((p,k)=>{
       const j=r.players.indexOf(p),l=r.ledger[j],s=p.stats,old=who(ref,p.version).stats
       const val=outcome(r,'value',r.n,!!k),change=val-outcome(ref,'value',ref.n,!!k)
       totals[k]+=val;loss[k]+=change;hurt[k]+=l.damage
       const n=r.duel.orders.filter(o=>o.dest===k).length
       const t=p.milestones.hit
       rows.push([caseLink(r,Math.floor((t||4200)/50)*50,v+' · '+r.seed+' ↗'),k?'V10':base,n,tick(t),num(l.damage),num(l.attackDeaths),signed(r.before[j]),signed(s.returned-old.returned),signed(s.upgrades-old.upgrades),signed(change)])
       return val
     })
     const z=r.players.indexOf(who(r,'V18.C'))
     const a=assets(r.ledger[z],r.players[z].stats).value,b=assets(ref.ledger[z],ref.players[z].stats).value
     const order=[...points,a],first=order.indexOf(Math.max(...order))
     army.push([caseLink(r,20000,v+' · '+r.seed+' ↗'),...order.map(num),signed(a-b),num(390*r.duel.orders.length),[base,'V10','第三家'][first]])
     wins+=Number(points[0]>points[1])
   }
   const gap=totals[0]-totals[1]
   summary.push([v+' · '+base,num(totals[0]),num(totals[1]),signed(gap),signed(loss[0]),signed(loss[1]),signed(loss[0]-loss[1]),wins+' / '+batch.length])
   line.push(base+' 在 '+batch.length+' 張圖中贏 '+wins+' 場，合計受傷 '+num(hurt[0])+' HP，同局 V10 受傷 '+num(hurt[1])+' HP。')
 }
 $('raidLead').textContent=line.join(' ')
 $('raidSummary').innerHTML=table(['攻擊組','候選總值','V10 總值','對 V10 分差','候選變化','V10 變化','分差改善','勝 V10'],summary)
 $('army').innerHTML=table(['回放','候選總值','V10 總值','第三家總值','第三家變化','出兵成本','第一名'],army)
 $('raidRows').innerHTML=table(['回放','被追方','派兵數','首次受擊','傷害紀錄','同刻死亡','T3,950 差','回運變化','升級變化','總值變化'],rows)
}
function pilotReport(){
 const j=sample('J')[0]
 const f=j&&selected('H0',j)
 $('pilot').hidden=!f
 if(!f)return
 const data=r=>{
   const i=r.players.indexOf(who(r)),s=r.players[i].stats
   return [s.harvest-s.remoteHarvest,s.returned,r.cost[i].remoteCars,r.cost[i].remoteCarCount,s.upgrades,outcome(r),outcome(r)-outcome(r,'value',r.n,true)]
 }
 const a=data(j),b=data(f)
 $('pilotRows').innerHTML=table(['策略','主房採收','外礦回運','外車支出','外車孵化數','升級點','經濟總值','總值比 V10'],[
   ...[f,j].map(r=>[caseLink(r,10000,name(r.variant)),...data(r).map(num)]),
   ['J − H0',...a.map((x,i)=>signed(x-b[i],i===2?-1:i===3?0:1))]
 ])
 $('pilotLead').innerHTML='改用 WORK 門檻後，回運變化 '+signed(a[1]-b[1])+'，外車支出變化 '+signed(a[2]-b[2],-1)+'。兩項相抵 '+signed(a[1]-b[1]-a[2]+b[2])+'。全基地終局總值變化 '+signed(a[5]-b[5])+'。'
}

// Cumulative counters are differenced at exact frame boundaries. For the
// initial period, use tick zero (not the snapshot after the first tick).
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
   for(const [n,j,x,y,role,cargo,duty] of frame.creeps){
     if(j!==i)continue
     dot(x,y,all?.68:.43,ink(n))
     if(cargo&&!all)dot(x,y,.18,'#fff8e3',ink(n),.02)
     if(role==='raider'){
       c.beginPath();c.arc(x,y,all?1.35:.75,0,Math.PI*2)
       c.strokeStyle='#ff786d';c.lineWidth=all?.52:.22;c.stroke()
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
   '<p class="note">'+'兩版皆計入重派時間和既有礦線價值。選房後 1,400 tick 內優先維持原線。'+'</p></div>'+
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
 $('raidFrame').hidden=!current.duel
 if(current.duel){
   const orders=current.duel.orders.filter(q=>q.tick<=frame.tick)
   $('raidFrame').textContent='第三家 V18.C 累計派兵 '+orders.length+' 隻，現場紅圈追兵 '+frame.creeps.filter(c=>c[4]==='raider').length+' 隻。'+[who(current),who(current,'V10')].map((p,k)=>{
     const l=frame.ledger[current.players.indexOf(p)]
     return (k?'V10':'H'+current.variant[1])+' 累計受傷 '+num(l.damage)+' HP、受擊死亡 '+l.attackDeaths+' 隻。'
   }).join(' ')
 }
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
 $('trigger').hidden=!['H7','H8','A8'].includes(current.variant)
 const r=current,s=who(r).milestones
 const c=r.decisions||tri.decisions
 $('counterDetails').hidden=!c
 $('counters').innerHTML=c?table(['彈性升級','保留送貨車','擋下加車','暫緩補升級工','孵化競爭','留守','帶貨返家','撤離'],[['flexTicks','protectedTicks','blockedCars','fundDenied','conflicts','riskWork','riskReturn','riskEvacuate'].map(k=>num(c[k]))]):''
 const names=uniq(tri.frames.map(f=>f.choice?.target||null))
 $('historyKey').innerHTML=names.map(n=>'<button data-room="'+tri.rooms.indexOf(n)+'"><span style="color:'+targetColor(n)+'">■</span> '+(n||'未設定')+'</button>').join('')
 const us=r.players.indexOf(who(r)),them=r.players.indexOf(who(r,'V10'))
 const first=f=>tri.frames.find(q=>f(q.scores[us],q.scores[them],q))?.tick
 const tags=[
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
   if(!variants.includes(v))v=variants.includes('H8')?'H8':variants[0]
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
 rounds=[...d.rounds,...(d.pilots||[]),...(d.attacks||[])].sort((a,b)=>previous[a.seed]-previous[b.seed])
 variants=Object.keys(groups).filter(v=>v!=='J'&&sample(v).length)
 if(sample('J').length)variants.push('J')
 if(!rounds.length)throw Error('沒有比賽資料')
 $('scope').innerHTML=opts('all','三圖合計')+uniq(rounds.map(r=>r.seed)).map(s=>opts(s,s)).join('')
 $('at').innerHTML=rounds[0].splits.map(f=>opts(f.tick,tick(f.tick))).join('')
 $('at').value=rounds[0].n
 $('at').onchange=$('scope').onchange=$('order').onchange=$('cumulative').onchange=$('baseline').onchange=leaderboard
 $('fleetWindow').onchange=fleetReport
 $('toFleet').onclick=()=>$('fleet').scrollIntoView()
 headlines();fleetReport();planner(d.planner);pilotReport();raidReport()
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
 $('toResults').onclick=()=>$('results').scrollIntoView()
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
   if(['fleet','results','planner','pilot','prefix','raids','bridge'].includes(id))$(id).scrollIntoView()
 }
 window.addEventListener('hashchange',load)
 load()
}
fetch('manifest.json').then(r=>r.json()).then(start).catch(fail)
