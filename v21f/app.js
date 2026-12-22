'use strict'
const $=id=>document.getElementById(id)
const num=n=>n==null?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:1})
const tick=t=>t?'T'+num(t):'—'
const opts=(k,s)=>'<option value="'+k+'">'+s+'</option>'
const table=(keys,rows)=>'<table><thead><tr>'+keys.map(k=>'<th scope="col">'+k+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(q=>'<td>'+q+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const groups={F:'V21.F 全局調度',E:'V21.E 基準'}
const colors={'V18.C':'#ffc574','V21.A':'#78e8bf','V10':'#87baff'}
const labels={economy:'日常經營',expand:'擴張外採',reserve:'保全儲備',sprint:'衝刺科技',emergency:'緊急應變',rebuild:'重建產線',recover:'降級復原'}
const name=v=>v==='B'?'B · 基礎運力':groups[v]||short[v]||v
const label=p=>p.version==='V21.A'?homeTag(current):p.version
const roomName=i=>'W'+(3-i%3)+'N'+(3-Math.floor(i/3))
const seat=p=>roomName(p.room)
const who=(r,v='V21.A')=>r.players.find(p=>p.version===v)
const ours=r=>who(r).stats,rival=r=>who(r,'V10').stats
const win=(rs,k)=>rs.filter(r=>ours(r)[k]>rival(r)[k]).length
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
const gameBtn=r=>'<button data-game="'+rounds.indexOf(r)+'" aria-pressed="'+(r===current)+'">'+(original(r)?'★ ':'')+r.seed+' · '+seat(who(r))+' ↗</button>'
const pct=(a,b)=>b?num(100*a/b)+'%':'—'
const divTable=(title,rows)=>'<div class="scroll">'+table(title,rows)+'</div>'
function counterpart(r){
 if(isShort(r)||r.variant==='B')return sample('F').find(q=>q.seed===r.seed&&q.i===r.i)
 return rounds.find(q=>groups[q.variant]&&q.variant!==r.variant&&q.seed===r.seed&&q.i===r.i&&q.n===r.n&&sides.every(v=>who(r,v).room===who(q,v).room))
}
const costOf=(r,side='V21.A')=>r.cost[r.players.indexOf(who(r,side))]
const upgradeGap=r=>ours(r).upgrades-rival(r).upgrades
const pctDelta=(a,b)=>b?((a>b?'+':'')+num(100*(a-b)/b)+'%'):'—'
function groupScore(){
 const v=current.variant,rs=sample(v)
 const pairs=sample('E').map(d=>[d,counterpart(d)]).filter(([,e])=>e)
 const us=sum(rs,r=>ours(r).upgrades),them=sum(rs,r=>rival(r).upgrades)
 const wins=win(rs,'upgrades')
 $('groups').innerHTML=variants.filter(v=>groups[v]).map(groupBtn).join('')
 pressurePanels()
 pilotPanel()
 $('lead').innerHTML='<b>'+name(v)+'</b> 在 '+rs.length+' 場中有 <b class="mint">'+wins+' 場</b>升級點領先 V10。合計 '+num(us)+' 點，與同局 V10 相差 '+signed(us-them)+' 點（'+pctDelta(us,them)+'）。'
 const metric=[
  ['升級勝過 V10',wins+' / '+rs.length],
  ['回運勝過 V10',win(rs,'returned')+' / '+rs.length],
  ['平均有效 WORK',num(sum(rs,r=>costOf(r).usedWork)/sum(rs,r=>r.n))],
  ['主房車占孵化費',pct(sum(rs,r=>costOf(r).homeCars),sum(rs,r=>costOf(r).spawn))]
 ]
 $('cards').innerHTML=metric.map(([label,x])=>'<div><small>'+label+'</small><strong>'+x+'</strong></div>').join('')
 const next=counterpart(current)
 $('compare').innerHTML=next?'<button data-v="'+next.variant+'">同一時點看 V21.'+next.variant+(isShort(current)?' 無追兵':'')+' →</button>':''
 $('basis').textContent='上方為終局合計。每局 '+num(current.n)+' tick，無指定追兵。回放可切換同席、同時刻的另一版本。'
 if(v==='B'){
   $('basis').textContent='B 僅測 ★ 原三席至 T6,000，沒有指定追兵。下方可切到同席 F，檢查基礎運力門檻帶來的差額。'
 }
 if(isShort(current)){
   const victim=current.patrolData.victim
   const whoGetsHit=current.players[victim].version==='V21.A'?'V21.F':'V10'
   $('lead').innerHTML='<b>'+whoGetsHit+'</b> 受到 '+current.patrolData.power+' ATTACK 追兵鎖定。這 '+rs.length+' 場的另一方沒有被指定追擊。'
   $('cards').innerHTML=[['受擊次數','attacks'],['同刻死亡','kills'],['損失身體成本','lostCost'],['損失貨物','lostCargo']].map(([k,key])=>'<div><small>'+k+'</small><strong>'+num(sum(rs,r=>r.patrolData[key]))+'</strong></div>').join('')
   $('basis').textContent='上方為指定方到 T6,000 的短測合計，不列入 E、F 主實驗。切回 F 可看同一時刻的無追兵組。'
 }
 const scope=$('scope')
 const subsets={all:pairs,original:pairs.filter(([d])=>original(d)),added:pairs.filter(([d])=>!original(d))}
 for(const o of scope.options)o.disabled=!subsets[o.value].length
 if(!subsets[scope.value].length)scope.value='all'
 scope.onchange=()=>pairedSummary(subsets[scope.value])
 scope.onchange()
}

function pairedSummary(pairs){
 if(!pairs.length){
   $('paired').textContent='等同席兩場都完成後，就能核對差距。'
   for(const k of ['gap','splits','diff'])$(k).replaceChildren()
   return
 }
 const ds=pairs.map(([d])=>d),es=pairs.map(([,e])=>e)
 const n=pairs.length,total=(rs,k)=>sum(rs,r=>ours(r)[k])
 const ePoints=total(es,'upgrades'),dPoints=total(ds,'upgrades')
 const gained=pairs.filter(([d,e])=>ours(e).upgrades>ours(d).upgrades).length
 const flip=pairs.filter(([d,e])=>upgradeGap(e)>0&&upgradeGap(d)<=0).length
 const lost=pairs.filter(([d,e])=>upgradeGap(e)<=0&&upgradeGap(d)>0).length
 $('paired').innerHTML=n+' 組同席對照中，F 有 <b>'+gained+' 席</b>升級點高於 E，合計變化 '+signed(ePoints-dPoints)+'（'+pctDelta(ePoints,dPoints)+'）。對同局 V10，升級勝場從 '+win(ds,'upgrades')+' 變為 '+win(es,'upgrades')+'，其中 <b class="mint">'+flip+' 席反超</b>、<b class="loss">'+lost+' 席失去領先</b>。'
 const row=(label,dd,ee)=>[label,num(total(dd,'upgrades')),num(total(ee,'upgrades')),signed(total(ee,'upgrades')-total(dd,'upgrades')),signed(sum(dd,upgradeGap)),signed(sum(ee,upgradeGap)),signed(total(ee,'returned')-total(dd,'returned'))]
 $('gap').innerHTML=table(['地圖 · 起點','E 升級點','F 升級點','F − E','E − V10','F − V10','回運 F − E'],[
   ...pairs.map(([d,e])=>row(gameBtn(current.variant==='E'?d:e),[d],[e])),
   row('合計',ds,es)
 ])
 const times=[3000,6000,9000,12000].filter(t=>pairs.flat().every(r=>r.splits.some(s=>s.tick===t)))
 $('splits').innerHTML=table(['時段','E 升級差','F 升級差','E 勝 V10','F 勝 V10','主房造車 F − E','有效 WORK F − E'],times.map((t,i)=>{
   const prior=times[i-1]||0
   function segment(rs){
     const delta=(r,key,side='V21.A',section='scores')=>{
       const value=x=>x?(r.splits.find(s=>s.tick===x)[section]?.[r.players.indexOf(who(r,side))]?.[key]??0):0
       return value(t)-value(prior)
     }
     const gaps=rs.map(r=>delta(r,'upgrades')-delta(r,'upgrades','V10'))
     return {points:sum(gaps,v=>v),wins:gaps.filter(g=>g>0).length,
       car:sum(rs,r=>delta(r,'homeCars','V21.A','cost')),work:sum(rs,r=>delta(r,'usedWork','V21.A','cost'))/((t-prior)*n)}
   }
   const d=segment(ds),e=segment(es)
   return [jump(t,tick(prior+1)+' – '+tick(t)),signed(d.points),signed(e.points),d.wins+' / '+n,e.wins+' / '+n,num(e.car-d.car),signed(e.work-d.work)]
 }))
 const labels=[],capacity=[],expense=[],parts=[]
 const changes=k=>sum(es,r=>costOf(r)[k])-sum(ds,r=>costOf(r)[k])
 const costChange=k=>{const x=changes(k);return x>0?'多花 '+num(x):x<0?'少花 '+num(-x):'支出相同'}
 const spendingSummary='<p>相對 E，F 的主房車'+costChange('homeCars')+'，外礦車'+costChange('remoteCars')+'，所有孵化合計'+costChange('spawn')+'。</p>'
 const workers=side=>sum(es,r=>costOf(r,side).usedWork)
 const workerGap=workers('V21.A')-workers('V10')
 const finalGap=sum(es,upgradeGap),helperGap=finalGap-workerGap
 const explanation=finalGap*helperGap>0&&Math.abs(finalGap)>=Math.abs(helperGap)?'，占總差額的 '+pct(helperGap,finalGap):''
 const workSummary='<p>F 相對同場 V10，總升級點差 '+signed(finalGap)+'。專職升級工差 '+signed(workerGap)+'，非專職單位差 '+signed(helperGap)+explanation+'。</p>'
 for(const [v,rs] of [['E',ds],['F',es]])for(const side of ['V21.A','V10']){
   const title=side==='V10'?'V10 · '+v+' 場':'V21.'+v
   const cost=k=>sum(rs,r=>costOf(r,side)[k])
   const stat=k=>sum(rs,r=>who(r,side).stats[k])
   const ticks=sum(rs,r=>r.n)
   const supply=stat('harvest')-stat('remoteHarvest')+stat('returned')
   const helpers=stat('upgrades')-cost('usedWork')
   parts.push([title,num(cost('usedWork')),num(helpers),pct(helpers,stat('upgrades')),num(stat('upgrades'))])
   labels.push([title,num(supply),num(stat('upgrades')),pct(stat('upgrades'),supply),num(stat('remoteHarvest')),num(stat('returned'))])
   expense.push([title,num(cost('spawn')),num(cost('homeCars')),num(cost('remoteCars')),num(cost('upgraderSpawn')),num(cost('build')),num(cost('repair')),num(cost('tower'))])
   capacity.push([title,num(cost('workTicks')/ticks),num(cost('usedWork')/ticks),pct(cost('usedWork'),cost('workTicks')),pct(cost('emptyWork'),cost('workTicks')),pct(cost('rangeWork'),cost('workTicks'))])
 }
 $('diff').innerHTML=spendingSummary+divTable(['組別','孵化合計','其中主房車','其中外礦車','其中升級工','建造','維修','塔攻防'],expense)+
   '<h3>專職升級工以外的貢獻</h3>'+workSummary+
   divTable(['組別','專職升級點','非專職升級點','非專職占比','合計'],parts)+
   '<p class="note">以升級總點數減去專職升級工的實際貢獻。V10 會讓原先採礦的工人改做升級。這些數字可以看出非專職人員的貢獻，但沒有逐個職業再細分。</p>'+
   divTable(['組別','供給量','升級點','升級點／供給','外採','回運'],labels)+
   divTable(['組別','平均名義 WORK','平均有效 WORK','利用率','空手比例','在射程內'],capacity)
}
const short={P:'追 F · 1 攻',T:'追 V10 · 1 攻',H:'追 F · 3 攻',V:'追 V10 · 3 攻'}
const powers=[['P','T'],['H','V']]
const isShort=r=>!!short[r.variant]
const homeTag=r=>isShort(r)?'V21.F':r.variant==='B'?'B 短測':'V21.'+r.variant
const tracked=()=>current.patrolData?.victim??current.players.indexOf(who(current))
const overlayTag=r=>isShort(current)?(current.players[tracked()].version==='V10'?'V10':'F')+' · '+(r===current?'受追擊':'無追兵'):homeTag(r)
function pilotPanel(){
 const tests=sample('B')
 $('pilot').hidden=!tests.length
 if(!tests.length)return
 $('experiments').insertAdjacentHTML('afterbegin',groupBtn('B')+'<button data-pilot>看運力短測 ↓</button>')
 const rows=[]
 for(const b of tests){
   const f=counterpart(b),end=f?.splits.find(s=>s.tick===6000)
   if(!end)continue
   const i=f.players.indexOf(who(f)),s=end.scores[i],u=ours(b)
   const values=[s.upgrades,u.upgrades,u.upgrades-s.upgrades,s.returned,u.returned,u.returned-s.returned,
     end.cost[i].remoteCars,costOf(b).remoteCars,costOf(b).remoteCars-end.cost[i].remoteCars]
   rows.push({b,values})
 }
 const total=Array.from({length:9},(_,i)=>sum(rows,r=>r.values[i]))
 const fmt=(label,values)=>[label,...values.map((v,i)=>i%3===2?signed(v,i===8?-1:1):num(v))]
 $('pilotLead').innerHTML=rows.length?'配對 '+rows.length+' 席，B 在 '+rows.filter(r=>r.values[2]>0).length+' 席多升級。合計升級點差 '+signed(total[2])+'，回運差 '+signed(total[5])+'，外礦車支出差 '+signed(total[8],-1)+'。':'等待 F 的同席紀錄。'
 $('pilotRows').innerHTML=table(['地圖 · 起點','F 升級','B 升級','升級差','F 回運','B 回運','回運差','F 外礦車費','B 外礦車費','車費差'],[
   ...rows.map(({b,values})=>fmt('<button data-case="'+rounds.indexOf(b)+'" data-t="6000" aria-pressed="'+(b===current)+'">'+b.seed+' · '+seat(who(b))+' ↗</button>',values)),
   ...(rows.length?[fmt('合計',total)]:[])
 ])
}
function pressurePanels(){
 const cases=rounds.filter(isShort)
 $('pressure').hidden=!cases.length
 $('experiments').replaceChildren()
 if(!cases.length)return
 $('experiments').innerHTML='<small>獨立短測</small>'+variants.filter(v=>short[v]).map(groupBtn).join('')+'<button data-pressure>比較追兵影響 ↓</button>'
 const controls=sample('F').filter(original)
 const at=(r,i,t)=>t===r.n?r.players[i].stats:r.splits.find(f=>f.tick===t)?.scores[i]
 const trial=r=>{
   const p=r.patrolData,i=p.victim,base=controls.find(q=>q.seed===r.seed&&q.i===r.i)
   if(!base)return
   const start=at(r,i,4000),end=at(r,i,6000),a=at(base,i,4000),b=at(base,i,6000)
   if(!start||!end||!a||!b)return
   const key=(s,e,k)=>e[k]-s[k]
   return {r,p,upgrade:key(start,end,'upgrades'),home:key(start,end,'returned'),
     baseUpgrade:key(a,b,'upgrades'),baseHome:key(a,b,'returned'),
     u:end.upgrades,bU:b.upgrades,h:end.returned,bH:b.returned}
 }
 const all=cases.map(trial).filter(Boolean)
 const totals=[],rows=[],gaps=[],cards=[]
 const link=(r,t,title)=>'<button data-case="'+rounds.indexOf(r)+'" data-t="'+t+'" aria-pressed="'+(r===current)+'">'+title+'</button>'
 for(const [left,right] of powers){
   const pairs=all.filter(x=>x.r.variant===left).map(x=>[x,all.find(y=>y.r.variant===right&&y.r.seed===x.r.seed&&y.r.i===x.r.i)]).filter(([,y])=>y)
   const n=pairs.length
   if(!n)continue
   const wins=pred=>pairs.filter(([f,v])=>pred(f,v)).length
   const economy=(f,v)=>f.upgrade>v.upgrade
   const survival=(f,v)=>f.p.kills<v.p.kills
   const equal=wins((f,v)=>f.p.kills===v.p.kills)
   const power=pairs[0][0].p.power
   cards.push('<div class="panel"><small>'+num(power)+' ATTACK · '+n+' 組配對</small><p><strong class="mint">F 兩項都贏 '+wins((f,v)=>economy(f,v)&&survival(f,v))+' / '+n+'</strong></p><p>升級點較多 '+wins(economy)+' 場。死亡較少 '+wins(survival)+' 場，死亡同數 '+equal+' 場。</p></div>')
   for(const [j,side] of ['F','V10'].entries()){
     const list=pairs.map(pair=>pair[j])
     const a=k=>sum(list,x=>x[k]),b=k=>sum(list,x=>x.p[k])
     totals.push([side+' · '+num(power)+' 攻',n,num(b('kills')),num(b('lostCost')),num(b('lostCargo')),num(b('attacks')),num(b('damage')),num(a('upgrade')),signed(a('upgrade')-a('baseUpgrade')),num(a('home')),signed(a('home')-a('baseHome'))])
   }
   for(const [f,v] of pairs){
     gaps.push([link(f.r,4000,f.r.seed+' · '+num(power)+' 攻'),num(f.upgrade),num(v.upgrade),signed(f.upgrade-v.upgrade),num(f.p.kills),num(v.p.kills),num(f.p.lostCost),num(v.p.lostCost),signed(f.home-v.home)])
   }
 }
 for(const seed of uniq(all.map(x=>x.r.seed)))for(const v of Object.keys(short)){
   const d=all.find(x=>x.r.seed===seed&&x.r.variant===v)
   if(!d)continue
   const {p,r}=d
   rows.push([link(r,4000,seed+' · '+short[v]),p.first?link(r,p.first,tick(p.first)):'—',num(p.attacks),num(p.kills),num(p.lostCost),num(p.lostCargo),num(d.u),signed(d.u-d.bU),num(d.h),signed(d.h-d.bH)])
 }
 $('joint').innerHTML=cards.join('')||'<p>等待兩邊完成受壓對照。</p>'
 $('patrolTotals').innerHTML=table(['受壓方','席數','死亡','戰損費','損失貨物','受擊','傷害','升級點','比無追兵','淨回運','比無追兵'],totals)
 $('pressureGap').innerHTML=table(['同圖／火力','F 升級','V10 升級','F 升級差','F 死亡','V10 死亡','F 戰損費','V10 戰損費','F 回運差'],gaps)
 $('patrolCases').innerHTML=table(['地圖 · 目標','首次受擊','受擊','死亡','戰損費','損失貨物','升級點','比無追兵','淨回運','比無追兵'],rows)
}
function pressureNow(){
 $('threat').hidden=!isShort(current)
 if(!isShort(current))return
 const p=current.patrolData,visible=frame.creeps.find(c=>c[4]==='raider')
 const status=frame.tick<4000?'追兵尚未出動':visible?'追兵在 '+roomButton(tri.rooms[visible[1]]):'此快照未見追兵'
 const first=p.first&&p.first<=frame.tick?'，首次受擊 '+tick(p.first):''
 const next={P:'T',T:'P',H:'V',V:'H'}[current.variant]
 const other=sample(next).find(r=>r.seed===current.seed&&r.i===current.i)
 $('threat').innerHTML='<b class="loss">'+name(current.variant)+'</b>　'+status+'。截至 '+tick(frame.tick)+'，指定方受擊 '+num(frame.scores[p.victim]?.hitsTaken)+' 次'+first+'。'+(other?' <button data-v="'+next+'">同時點改看 '+name(next)+' →</button>':'')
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

const roles={u:'升級工',m:'礦工',c:'運輸車',w:'彈性工',b:'建築工',d:'鋪路工',scout:'偵察兵',rv:'預約員',rc:'外礦車',rm:'外礦工'}
const alloc={idle:'沒有新增孵化',rebuild:'主房基本人力優先',home:'優先主房訂單',remote:'外礦先孵化',payback:'加車回本不足或缺觀測',reserve:'保全主房生產',wait:'等待能源'}
const riskWhy={unknown:'撤退時間不明',loaded:'已有回運任務或滿載',expiry:'即將到期',lethal:'估計傷害足以致命',fire:'高火力敵人逼近',cost:'預估損失超過收益',protect:'優先保住貨物',yield:'仍有生產機會'}
const riskAct={work:'繼續工作',return:'帶貨回家',evacuate:'撤離'}
function tactical(){
 const host=$('orchestrator')
 host.hidden=current.variant==='E'
 if(host.hidden)return
 const home=frame.home||{},flex=home.flex,s=home.supply,b=frame.budget,r=frame.risk,q=r?.sample
 $('sampleTime').textContent=tick(frame.tick)+' · 每 50 tick 取樣'+(current.variant==='B'?' · B 使用基礎運力門檻':'')
 const role=v=>roles[v]||'—'
 const proposal=v=>v?role(v):'無'
 const allocation=b?.winner?'孵化'+role(b.winner)+'，花費 '+num(b.cost):alloc[b?.reason]||'本幀沒有新提案'
 const support=s?.priority?'保留一車補升級區':s?.risk?'預測缺糧，尚未指定優先車':'未指定優先車'
 const issue=home.fund===true?'加派判定通過':home.fund===false?'未達加派門檻':'此刻未記錄回本判定'
 const move=q?role(q.role)+' · '+riskAct[q.action]+'，'+(riskWhy[q.reason]||'按風險評估'):r?.power?'外礦有敵情，尚無個別估算':'沒有單位風險樣本'
 const card=(title,msg,measures,note,threat=false)=>'<article'+(threat?' class="warn"':'')+'><h4>'+title+'</h4><p>'+msg+'</p>'+stats(measures)+'<p class="note">'+note+'</p></article>'
 $('signals').innerHTML=
  card('轉職與供給',support,[['轉升級礦工',flex?.miners],['轉升級建築工',flex?.builders],['彈性 WORK',flex?.work],['12 tick 缺口',s?.loss]],issue+(home.gain==null?'。':'，預估增量 '+num(home.gain)+'。'))+
  card('全局孵化',allocation,[['本次費用',b?.cost],['加車估值',b?.benefit],['加車費用',b?.charge]],
    b?'主房提案 '+proposal(b.home)+'，外礦提案 '+proposal(b.remote)+'。'+(b.winner?alloc[b.reason]+'。':'')+(b.charge!=null&&b.benefit==null?'近 600 tick 觀測不足。':''):'未記錄孵化排程。')+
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
 drawMap();decision();budget();pressureNow();tactical()
 const zoom=+$('zoom').value
 $('ranking').innerHTML='<div class="top"><small>快照 '+tick(frame.tick)+'</small><small>'+(zoom<0?'各自主房':tri.rooms[zoom])+'</small></div>'+
  [who(current),who(current,'V10'),who(current,'V18.C')].map(p=>{
    const s=frame.scores[current.players.indexOf(p)]
    const q=zoom<0?p.room:zoom
    const field=frame.creeps.filter(c=>c[0]===current.players.indexOf(p)&&c[1]===q)
    const count=(a,b)=>field.filter(c=>c[4]===a||c[4]===b).length
    const {homeCars,usedWork}=frame.cost[current.players.indexOf(p)]
    const numbers=[['升級點',s.upgrades],['非專職',s.upgrades-usedWork],['主房車費',homeCars],['有效 WORK',usedWork/frame.tick],['回運',s.returned]]
    return '<div class="side"><div class="top"><b style="color:'+colors[p.version]+'">'+label(p)+'</b><small>'+seat(p)+'　RCL '+s.rcl+'　'+(labels[s.mode]||'')+'</small></div>'+
     '<small>'+tri.rooms[q]+'　升級工 '+count('u','u')+'　彈性工 '+count('w','w')+'　礦工 '+count('m','rm')+'　運輸車 '+count('c','rc')+'</small><div class="numbers">'+numbers.map(([k,v])=>'<div><small>'+k+'</small><strong>'+num(v)+'</strong></div>').join('')+'</div></div>'
  }).join('')
}
function events(){
 const r=current,s=who(r).milestones
 const c=r.decisions||tri.decisions
 $('counterDetails').hidden=!c
 $('counters').innerHTML=c?table(['彈性升級','保留送貨車','擋下加車','暫緩補升級工','孵化競爭','留守','帶貨返家','撤離'],[['flexTicks','protectedTicks','blockedCars','fundDenied','conflicts','riskWork','riskReturn','riskEvacuate'].map(k=>num(c[k]))]):''
 const names=uniq(tri.frames.map(f=>f.choice?.target||null))
 $('historyKey').innerHTML=names.map(n=>'<button data-room="'+tri.rooms.indexOf(n)+'"><span style="color:'+targetColor(n)+'">■</span> '+(n||'未設定')+'</button>').join('')
 const us=r.players.indexOf(who(r)),them=r.players.indexOf(who(r,'V10'))
 const first=f=>tri.frames.find(q=>f(q.scores[us],q.scores[them],q))?.tick
 const tags=[
   ['追兵可出動',isShort(r)?4000:null],['指定方首次受擊',r.patrolData?.first],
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
   table(['同時出現','首次同房','同房 tick','三格內 tick','同房外採 tick','同礦採收 tick'],r.pairs.map(p=>[label(r.players[p.a])+' × '+label(r.players[p.b]),tick(p.first),...[p.roomTicks,p.nearTicks,p.mineTicks,p.sameTicks].map(num)]))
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
async function open(v,seed,i,t=9000,focus=-1){
 pause()
 const n=++token
 document.body.setAttribute('aria-busy','true')
 try{
   tri=peer=null
   $('error').textContent=''
   $('replay').style.opacity='.55'
   if(!variants.includes(v))v=variants.includes('F')?'F':variants[0]
   const rs=sample(v)
   if(!rs.some(r=>r.seed===Number(seed)))seed=rs.find(r=>r.seed===717435)?.seed||rs[0].seed
   const onMap=rs.filter(r=>r.seed===Number(seed))
   current=onMap.find(r=>r.i===Number(i))||onMap.find(original)||onMap[0]
   $('seed').innerHTML=uniq(rs.map(r=>r.seed)).map(q=>opts(q,q)).join('')
   $('seed').value=current.seed
   $('round').innerHTML=onMap.map(q=>opts(q.i,(original(q)?'★ ':'')+seat(who(q))+' · 輪換 '+(q.i+1))).join('')
   $('round').value=current.i
   $('round').disabled=onMap.length<2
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
 rounds=[...d.rounds,...(d.patrol||[]),...(d.pilots||[])].sort((a,b)=>a.seed-b.seed||a.i-b.i)
 variants=Object.keys({...groups,...short,B:true}).filter(v=>sample(v).length)
 $('downloads').innerHTML='<a href="results.csv">下載全部成績 CSV ↓</a>'
 $('seed').onchange=$('round').onchange=()=>open(current.variant,$('seed').value,$('round').value,time,$('zoom').value)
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
     const goUp=b.closest('#results')
     open(k.v,current.seed,current.i,time,$('zoom').value)
     if(goUp)$('groups').scrollIntoView()
   }
   if(k.pilot!=null)$('pilot').scrollIntoView()
   if(k.pressure!=null)$('pressure').scrollIntoView()
   if(k.case!=null){
     const r=rounds[Number(k.case)]
     open(r.variant,r.seed,r.i,k.t,-1)
     $('replay').scrollIntoView()
   }
   if(k.game){
     const r=rounds[Number(k.game)]
     open(r.variant,r.seed,r.i,time,$('zoom').value)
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
 const load=()=>open(...location.hash.slice(1).split('/'))
 window.addEventListener('hashchange',load)
 load()
}
fetch('manifest.json').then(r=>r.json()).then(start).catch(fail)
