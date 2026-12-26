'use strict'
const $=id=>document.getElementById(id)
const num=n=>n==null?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:1})
const tick=t=>t?'T'+num(t):'—'
const opts=(k,s)=>'<option value="'+k+'">'+s+'</option>'
const table=(keys,rows)=>'<table><thead><tr>'+keys.map(k=>'<th scope="col">'+k+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(q=>'<td>'+q+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const groups={C:'V21.C 原版',D:'V21.D 車隊調度',G:'G 遇競爭才啟動',Q:'Q 限制換線 · 短測'}
const colors={'V18.C':'#ffc574','V21.A':'#78e8bf','V10':'#87baff'}
const labels={economy:'日常經營',expand:'擴張外採',reserve:'保全儲備',sprint:'衝刺科技',emergency:'緊急應變',rebuild:'重建產線',recover:'降級復原'}
const name=v=>groups[v]||v
const label=p=>p.version==='V21.A'?name(current.variant):p.version
const roomName=i=>'W'+(3-i%3)+'N'+(3-Math.floor(i/3))
const seat=p=>roomName(p.room)
const who=(r,v='V21.A')=>r.players.find(p=>p.version===v)
const ours=r=>who(r).stats,rival=r=>who(r,'V10').stats
const win=(rs,k)=>rs.filter(r=>ours(r)[k]>rival(r)[k]).length
const sum=(rs,fn)=>rs.reduce((a,r)=>a+fn(r),0)
const uniq=list=>[...new Set(list)]
const signed=(x,sign=1)=>'<span class="'+(x*sign>0?'mint':x*sign<0?'loss':'')+'">'+(x>0?'+':'')+num(x)+'</span>'
let rounds,variants,current,tri,frame,time=1,token=0,playId=0
const sample=v=>rounds.filter(r=>r.variant===v)
const groupBtn=v=>'<button data-v="'+v+'" aria-pressed="'+(v===current.variant)+'">'+name(v)+'</button>'
const jump=(t,s)=>'<button data-jump="'+t+'">'+s+'</button>'

const previous={717435:0,506978:1,673934:2}
const original=r=>previous[r.seed]===r.i
const version=v=>v==='V21.A'?'我方':v
const sides=['V21.A','V10','V18.C']
const playersOf=r=>sides.map(v=>who(r,v))
const flowOf=(r,p)=>r.flow?.[r.players.indexOf(p)]||{}
const gameBtn=r=>'<button data-game="'+rounds.indexOf(r)+'" aria-pressed="'+(r===current)+'">'+(original(r)?'★ ':'')+r.seed+' · '+seat(who(r))+' ↗</button>'
const pct=(a,b)=>b?num(100*a/b)+'%':'—'
const divTable=(title,rows)=>'<div class="scroll">'+table(title,rows)+'</div>'
function counterpart(r,other=r.variant==='C'?'D':'C'){
 return rounds.find(q=>q.variant===other&&q.seed===r.seed&&q.i===r.i&&(q.n===r.n||r.variant==='Q')&&sides.every(v=>who(r,v).room===who(q,v).room))
}
function groupScore(){
 const v=current.variant,rs=sample(v),old=rs.filter(original)
 const pairs=sample('C').map(r=>[r,counterpart(r)]).filter(([,q])=>q)
 const against=(r,k)=>ours(r)[k]-rival(r)[k]
 const delta=(arr,k)=>sum(arr,r=>against(r,k))
 const winRate=(arr,k)=>win(arr,k)+' / '+arr.length
 const oldWins=k=>winRate(old,k)
 const limited=v==='G'
 const cards=[['外採勝過 V10','remoteHarvest'],['回運勝過 V10','returned'],['升級勝過 V10','upgrades']]
 $('groups').innerHTML=variants.map(groupBtn).join('')
 $('lead').innerHTML='<b>'+name(v)+'</b> 在上輪三個起點中，外採勝 '+oldWins('remoteHarvest')+' 場，回運勝 '+oldWins('returned')+' 場。'+(limited?'這三場':'加上輪換後，')+'回運合計比同場 V10 '+(delta(rs,'returned')<0?'少 ':delta(rs,'returned')>0?'多 ':'相同')+(delta(rs,'returned')?num(Math.abs(delta(rs,'returned')))+' 能源':'')+'。'
 $('cards').innerHTML=cards.map(([k,key])=>{
   const n=win(rs,key)
   return '<div><small>'+k+'</small><strong>'+winRate(rs,key)+'</strong> '+pct(n,rs.length)+'<div class="bar"><i style="width:'+100*n/rs.length+'%"></i></div></div>'
 }).join('')+'<div><small>合計回運差 · 對 V10</small><strong>'+signed(delta(rs,'returned'))+'</strong></div>'
 const other=counterpart(current)
 $('compare').innerHTML=other?'<button data-v="'+other.variant+'">同一時點看 '+name(other.variant)+' →</button>':''
 $('basis').textContent=(v==='Q'?'只限制 C 的主動換房。原線或候選線最近觀察到他人採能才會比較換線收益。':limited?'G 只測上輪的三個 ★ 起點。看見外礦有對手採收時啟用 D，最後一次觀察後延續 300 tick。':'C、D 各跑 3 張圖 × 3 個起點。切到 G 會回到同圖 ★ 起點。')+'每場 '+num(current.n)+' tick，上方為 '+name(v)+' 的終局成績。'
 const origin=pairs.filter(([c])=>original(c)),added=pairs.filter(([c])=>!original(c))
 const scoreRow=(label,list)=>{
   const a=list.map(([c])=>c),b=list.map(([,d])=>d)
   const gap=(q,k)=>signed(delta(q,k))
   return [label,gap(a,'remoteHarvest'),gap(a,'returned'),gap(b,'remoteHarvest'),gap(b,'returned'),gap(b,'upgrades')]
 }
 const lines=origin.map(([c,d])=>scoreRow(gameBtn(counterpart(c,v)||c),[[c,d]]))
 for(const [label,list] of [['★ 原起點合計',origin],['新增輪換合計',added],['所有起點合計',pairs]]){
  if(list.length)lines.push(scoreRow(label,list))
 }
 $('original').innerHTML=table(['我方 − 同局 V10','C 外採差','C 回運差','D 外採差','D 回運差','D 升級差'],lines)
 const quiet=sample('Q').map(q=>{
   const c=counterpart(q,'C')
   const s=c?.splits.find(f=>f.tick===3950)?.scores[c.players.indexOf(who(c))]
   return {c,q,s,b:ours(q)}
 }).filter(o=>o.s)
 $('routeTest').hidden=!quiet.length
 if(quiet.length){
   const keys=['returned','upgrades']
   const count=key=>sum(quiet,o=>+(o.b[key]>o.s[key]))
   const deltas=rows=>keys.map(k=>signed(sum(rows,o=>o.b[k]-o.s[k])))
   const changes=rows=>['s','b'].map(key=>num(sum(rows,o=>o[key].switches)))
   $('routeLead').innerHTML='限制換線後，'+quiet.length+' 席中有 <b>'+count('returned')+' 席回運較多</b>，<b>'+count('upgrades')+' 席升級較多</b>。'
   $('routeRows').innerHTML=table(['同席回放','C 換房','Q 換房','回運差','升級差'],
     [...quiet.map(o=>[gameBtn(o.q),...changes([o]),...deltas([o])]),['合計',...changes(quiet),...deltas(quiet)]])
 }
 const gates=sample('G')
 $('gateResults').hidden=!gates.length
 $('gScores').innerHTML=table(['地圖 · 起點','D 啟用時間','首次觸發','C 回運差','D 回運差','G 回運差','G 外採差','G 升級差'],gates.map(r=>{
   const c=counterpart(r,'C'),d=counterpart(r,'D')
   const first=r.gate?.first
   return [gameBtn(r),num(r.gate?.ticks||0)+' tick',first?'<button data-trigger="'+rounds.indexOf(r)+'">'+tick(first)+' ↗</button>':'—',
     ...[c,d,r].map(q=>q?signed(against(q,'returned')):'—'),signed(against(r,'remoteHarvest')),signed(against(r,'upgrades'))]
 }))
 const scope=$('scope')
 const byScope={original:origin,added,all:pairs}
 for(const o of scope.options)o.disabled=!byScope[o.value].length
 if(!byScope[scope.value].length)scope.value='all'
 const drawScope=()=>pairedSummary(byScope[scope.value])
 scope.onchange=drawScope
 drawScope()
 $('caseTitle').textContent=name(v)+'　逐場對照同局 V10'
 $('games').innerHTML=table(['地圖 · 起點','外採量','回運量','外採差','回運差','升級差','換房次數','外採房'],rs.map(r=>[
   gameBtn(r),num(ours(r).remoteHarvest),num(ours(r).returned),...['remoteHarvest','returned','upgrades'].map(k=>signed(against(r,k))),num(ours(r).switches),Object.keys(ours(r).rooms||{}).filter(k=>ours(r).rooms[k]>0).join('、')||'—'
 ]))
 $('evidence').innerHTML=table(['地圖 · 起點','同房外採 tick','同礦外採 tick','競爭加分快照','首次觀察'],rs.map(r=>{
   const e=r.evidence||{}
   const link=e.first?'<button data-look="'+rounds.indexOf(r)+'">'+tick(e.first)+' ↗</button>':'—'
   return [r.seed+' · '+seat(who(r)),num(e.overlap),num(e.same),num(e.bonus),link]
 }))
 const times=uniq(rs.flatMap(r=>r.splits.map(f=>f.tick))).sort((a,b)=>a-b)
 $('splits').innerHTML='<p>'+name(v)+' 對同場 V10，以累積值計算勝場與總差額。點時間跳回這局。</p>'+divTable(['時間','外採勝','回運勝','升級勝','外採差','回運差','升級差'],times.map(t=>{
   const samples=rs.map(r=>{
     const split=r.splits.find(f=>f.tick===t)
     return split?playersOf(r).map(p=>split.scores[r.players.indexOf(p)]):null
   }).filter(Boolean)
   const keys=['remoteHarvest','returned','upgrades']
   return [jump(t,tick(t)),...keys.map(k=>samples.filter(([us,them])=>us[k]>them[k]).length+' / '+samples.length),...keys.map(k=>signed(sum(samples,([us,them])=>us[k]-them[k])))]
 }))
}

function pairedSummary(chosen){
 const ab=chosen.map(([c])=>c),db=chosen.map(([,d])=>d)
 const total=(set,v,k)=>sum(set,r=>who(r,v).stats[k])
 const net=(side,k)=>total(db,side,k)-total(ab,side,k)
 $('diff').innerHTML='<p>同圖同席 '+chosen.length+' 對，差額為 D 場減 C 場。對手的升降也可能受繞路、擁擠、轉礦和第三方影響，不能全歸因於我方搶礦。</p>'+
  divTable(['玩家','C 場回運','D 場回運','回運差','外採差','主採差','升級差'],sides.map(s=>[
    version(s),num(total(ab,s,'returned')),num(total(db,s,'returned')),signed(net(s,'returned')),signed(net(s,'remoteHarvest')),signed(net(s,'harvest')-net(s,'remoteHarvest')),signed(net(s,'upgrades'))
  ]))
 const labor=[]
 for(const [tag,list] of [['C',ab],['D',db]])for(const s of ['V21.A','V10']){
   const staff=k=>sum(list,r=>r.staff[r.players.indexOf(who(r,s))][k])
   const home=total(list,s,'harvest')-total(list,s,'remoteHarvest')
   const gross=home+total(list,s,'returned'),up=total(list,s,'upgrades')
   labor.push([s==='V21.A'?'V21.'+tag:'V10 · '+tag+' 場',num(staff('cars')/staff('frames')),num(staff('up')/staff('frames')),pct(staff('empty'),staff('up')),num(gross),num(up),pct(up,gross)])
 }
 $('diff').innerHTML+='<h3>運得回來，為何升級還輸？</h3>'+
   divTable(['對照','平均專職車數','平均升級工數','升級工空手比例','主採＋回運','升級點','升級點／供給'],labor)+
   '<p class="note">每 50 tick 取樣，按角色統計人數。空手可能剛好用完能源，不能直接當成停工。供給未扣掉孵化、建造及損耗，身體大小也會影響工作能力。比例用來找下一個要檢查的環節。</p>'
 const ledgerRows=[]
 const gapRows=[]
 const beat=r=>ours(r).returned>rival(r).returned
 const flip=chosen.filter(([c,d])=>!beat(c)&&beat(d)).length
 const lost=chosen.filter(([c,d])=>beat(c)&&!beat(d)).length
 const improved=chosen.filter(([c,d])=>ours(d).returned>ours(c).returned).length
 const summary='<p>'+chosen.length+' 組同圖同席中，D 的回運高於 C 共 <b>'+improved+' 席</b>。看同局 V10，從落後或平手轉為領先的有 <b class="mint">'+flip+' 席</b>，失去領先的有 <b class="loss">'+lost+' 席</b>。</p>'
 const gap=(q,k)=>sum(q,r=>ours(r)[k]-rival(r)[k])
 for(const [tag,list] of [['C',ab],['D',db]]){
   const mining=gap(list,'remoteHarvest'),returned=gap(list,'returned')
   gapRows.push(['V21.'+tag,signed(mining),signed(returned-mining),signed(returned),num(sum(list,r=>ours(r).switches))])
   for(const s of ['V21.A','V10']){
     const f=k=>sum(list,r=>flowOf(r,who(r,s))[k]||0)
     ledgerRows.push([s==='V21.A'?'V21.'+tag:'V10 · '+tag+' 場',num(f('harvested')),num(total(list,s,'returned')),num(f('delivered')),num(f('transit')),num(f('ground')),num(f('decay')),num(f('taken')),num(f('poached')),num(f('spent')),num(f('residual')-f('ground')-f('decay')-f('spent')-f('taken')+f('poached')),pct(f('cargoTicks'),f('capacityTicks'))])
   }
 }
 $('gap').innerHTML=summary+divTable(['相對同局 V10','① 外採差','② 從外採到回運的差距變化','① ＋ ② 回運差','我方換房次數'],gapRows)
 $('ledger').innerHTML='<p>合計 '+chosen.length+' 對終局數字，地堆和在途只加總各局結束當下的存量。交貨、地堆、衰減與雙方撿取均為估值。</p>'+
   divTable(['對照','外採','回運','交貨下限','在途','地堆','衰減','被撿','撿對手','外房消耗','待釐清','外房實載率'],ledgerRows)+
   '<p class="note">「待釐清」取跨房餘額減地堆、衰減、消耗、被撿，再加撿到他人的能源。包含未歸屬的轉手、死亡或估算誤差。交貨保守估算回程單位在主房直接移交的外來能源。外房實載率按外房所有單位逐 tick 的載量總和除以容量總和，包含空車去程。不能單憑比率高低判斷車隊是否足夠。</p>'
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
     if(duty){
       c.beginPath();c.arc(x,y,all?1.15:.69,0,Math.PI*2)
       c.strokeStyle=duty==='evacuate'?'#ffc574':'#d9aeff';c.lineWidth=all?.4:.18;c.stroke()
     }

   }
   if(selected){
     c.strokeStyle='#79e6bf';c.lineWidth=all?.52:.26;c.strokeRect(-.17,-.17,49.34,49.34)
   }
   if(all){
     const tag=owner>=0?room+' · '+(current.players[owner].version==='V21.A'?(current.variant==='G'?'G':'V21.'+current.variant):current.players[owner].version):selected?room+' · 目標':room
     c.font='bold 2.8px system-ui';c.lineWidth=.6;c.strokeStyle='#08111d';c.strokeText(tag,1,2.75)
     c.fillStyle=selected?'#79e6bf':ink(owner);c.fillText(tag,1,2.75)
   }
 })
}
function trend(){
 const el=$('trend'),c=el.getContext('2d'),w=el.width,h=el.height,k=$('metric').value
 const value=(f,i)=>{
    const s=f.scores[i]
    if(k==='home')return s.harvest-s.remoteHarvest
    if(k.startsWith('flow.'))return f.flow?.[i]?.[k.slice(5)]||0
    return s[k]||0
 }
 const frames=tri.frames,peak=Math.max(1,...frames.flatMap(f=>f.scores.map((s,i)=>value(f,i))))
 const x=t=>13+(w-26)*t/current.n,y=v=>h-14-(h-36)*v/peak
 c.clearRect(0,0,w,h)
 c.lineWidth=2;c.strokeStyle='#2f4657'
 for(const t of [0,.5,1]){
   c.beginPath();c.moveTo(13,y(peak*t));c.lineTo(w-13,y(peak*t));c.stroke()
 }
 c.font='26px system-ui';c.fillStyle='#b8c9d6';c.fillText(num(peak),18,50)
 current.players.forEach((p,i)=>{
   c.strokeStyle=ink(i);c.lineWidth=4;c.beginPath()
   for(const f of frames)c.lineTo(x(f.tick),y(value(f,i)))
   c.stroke()
 })
 c.strokeStyle='#fff9';c.lineWidth=2;c.beginPath();c.moveTo(x(time),0);c.lineTo(x(time),h);c.stroke()
}

const why={baseline:'等待礦線評估',explore:'仍在偵察，暫無可投資的礦線',income:'依預期收益維持目前目標',contest:'對手已採礦，優先爭取還能採到的能源',protect:'保留原線，暫不轉投其他礦區',redirect:'其他礦線的預估優勢超過轉線成本',cooldown:'剛投入新礦線，持續觀測回運',recall:'暫停外採並召回外勤'}
const stats=arr=>'<div class="stats">'+arr.map(([key,v])=>'<div><small>'+key+'</small><strong>'+num(v)+'</strong></div>').join('')+'</div>'
const roomButton=room=>'<button data-room="'+tri.rooms.indexOf(room)+'">'+room+' ↗</button>'
const tones=['#92e4c8','#8ab9f9','#fcb76f','#b999f9','#99cf73','#dfa8bd','#86c8ce','#ff9977','#f5e9a5']
const targetColor=name=>tones[tri.rooms.indexOf(name)]||'#344150'
function historyBar(){
 drawBand('history',f=>targetColor(f.choice?.target))
 if(current.variant==='G')drawBand('policies',f=>f.gate?.active?'#79e6bf':'#ffc574')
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
 const d=frame.choice||{},fleet=frame.fleetD||[],gate=frame.gate,active=current.variant==='D'||!!gate?.active
 const panel=$('gate')
 $('gateStrip').hidden=current.variant!=='G'
 if(current.variant==='G'){
   const description={
     harvest:'觀測到對手採收，啟用車隊調度',
     hold:'延續上次觀測後的調度',
     expired:'觀測期限已過，回到原版',
     clear:'等待對手採礦訊號'
   }
   panel.innerHTML='<b class="'+(active?'mint':'gold')+'">G 目前採用 '+(active?'V21.D':'V21.C')+'</b>　'+
     (description[gate?.reason]||description.clear)+'。'+
     (gate?.room?'上次觸發房間 '+gate.room+'。':'')+
     (gate?.harvest?'觀測採量 '+num(gate.harvest)+'。':'')+
     (active&&gate.ticksLeft<300?'距離上次觸發 '+num(300-gate.ticksLeft)+' tick。':'')+
     (active?'剩餘 '+num(gate.ticksLeft)+' tick。':'')
 }
 const rows=(d.options||[]).map(o=>[roomButton(o.name)+(o.name===d.target?' <b class="mint">採用</b>':''),num(o.score),num(o.steps),num(o.remaining),num(o.pressure),num(o.denial),num(o.net),num(o.rate),num(o.age)])
 $('candidates').innerHTML=rows.length?table(['候選房','總分','步數','剩餘能源','對手採收','競爭加分','預估淨回報','實卸 / tick','情報距今'],rows):'<p class="empty">這張快照沒有可評分的候選礦線。</p>'
 let gain=d.gain,toll=d.toll
 const [top]=(d.options||[]),chosen=d.options?.find(o=>o.name===d.target)
 if(!active&&top&&chosen&&chosen.score<top.score&&['cooldown','protect'].includes(d.reason)){
   gain=top.score-chosen.score
   toll=300+Math.round((top.steps+chosen.steps)*Math.max(2,chosen.rate))
 }
 const cost=toll>0?stats([['換線增益',gain],['換線門檻'+(active?'':'估值'),toll]]):''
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
   '<p class="note">'+(active?'D 計入重派時間和既有礦線價值，選房後 1,400 tick 內優先維持原線。增益與門檻只在有更高分的替代線且允許評估時顯示。':'C 納入往返距離與交貨速度，選房後 450 tick 內優先維持原線。')+'</p></div>'+
   '<div><div class="top"><h3>外採車隊</h3>'+roomButton(seat(home))+'</div>'+
   (active&&fleetStats?fleetStats:stats([['外採車',trucks.length],['載貨',cargo],['主房以外',trucks.filter(c=>c[1]!==home.room).length]]))+
   '<p class="note">'+(active?'有效運力只算剩餘壽命足夠的車。目標依產量、往返時間、積貨和附近對手估算。':'C 沿用原本的派車規則。切到 D 可查看每條礦線的運力與需求。')+'</p></div>'
 flowPanel()
}

function draw(){
 $('clock').textContent=tick(Math.floor(time))+' / '+num(current.n)
 $('slider').value=Math.floor(time)
 let lo=0,hi=tri.frames.length
 while(hi-lo>1){const m=(lo+hi)>>1;if(tri.frames[m].tick<=time)lo=m;else hi=m}
 trend();historyBar()
 if(playId&&frame===tri.frames[lo])return
 frame=tri.frames[lo]
 drawMap();decision()
 const zoom=+$('zoom').value, q=zoom===-1?tri.rooms.indexOf(frame.choice?.target):zoom,held=frame.holders?.[q]
 $('ranking').innerHTML='<div class="top"><small>快照 '+tick(frame.tick)+'</small><small>'+(q<0?'主房外全體':tri.rooms[q]+' 預約 · '+(held>=0?label(current.players[held]):'無'))+'</small></div>'+
  [who(current),who(current,'V10'),who(current,'V18.C')].map(p=>{
    const s=frame.scores[current.players.indexOf(p)]
    const field=frame.creeps.filter(c=>c[0]===current.players.indexOf(p)&&(q<0?c[1]!==p.room:c[1]===q))
    const count=(a,b)=>field.filter(c=>c[4]===a||c[4]===b).length
    const numbers=[['升級點',s.upgrades],['主採',s.harvest-s.remoteHarvest],['外採',s.remoteHarvest],['回運',s.returned],['人口',s.alive]]
    return '<div class="side"><div class="top"><b style="color:'+colors[p.version]+'">'+label(p)+'</b><small>'+seat(p)+'　RCL '+s.rcl+'　'+(labels[s.mode]||'')+'</small></div>'+
     '<small>'+(q<0?'所有外房':tri.rooms[q])+'　專職礦工 '+count('m','rm')+'　運輸車 '+count('c','rc')+'　攜能 '+num(field.reduce((n,c)=>n+c[5],0))+'</small><div class="numbers">'+numbers.map(([k,v])=>'<div><small>'+k+'</small><strong>'+num(v)+'</strong></div>').join('')+'</div></div>'
  }).join('')
}
function events(){
 const r=current,s=who(r).milestones
 const names=uniq(tri.frames.map(f=>f.choice?.target||null))
 $('historyKey').innerHTML=names.map(n=>'<button data-room="'+tri.rooms.indexOf(n)+'"><span style="color:'+targetColor(n)+'">■</span> '+(n||'未設定')+'</button>').join('')
 const us=r.players.indexOf(who(r)),them=r.players.indexOf(who(r,'V10'))
 const first=f=>tri.frames.find(q=>f(q.scores[us],q.scores[them],q))?.tick
 const tags=[['我方首採外礦',s.remote],['首次回運',s.firstReturn],['首次換房',s.switch],['外採領先、回運落後',first((a,b)=>a.remoteHarvest>b.remoteHarvest&&a.returned<b.returned)],['回運領先',first((a,b)=>a.returned>b.returned)],['首次觸發 D',r.gate?.first],['比較換線成本',first((a,b,f)=>f.choice?.toll>0)],['車隊低於目標',first((a,b,f)=>f.fleetD?.some(l=>l.capacity<l.goal))]].filter(a=>a[1]).sort((a,b)=>a[1]-b[1])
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
   tri=null
   $('error').textContent=''
   $('replay').style.opacity='.55'
   if(!variants.includes(v))v=variants.includes('D')?'D':variants[0]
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
   const result=await read(current)
   if(token!==n)return
   tri=result
   $('zoom').innerHTML=opts(-1,'九宮格')+tri.rooms.map((name,i)=>opts(i,name+(i===4?' 中央':' '))).join('')
   $('zoom').value=tri.rooms[focus]?focus:-1
   $('slider').max=current.n

   events();seek(t)
 }catch(e){if(n===token)fail(e)}
 finally{if(n===token){document.body.setAttribute('aria-busy','false');$('replay').style.opacity='1'}}
}
function start(d){
 rounds=d.rounds.slice().sort((a,b)=>a.seed-b.seed||a.i-b.i)
 variants=Object.keys(groups).filter(v=>sample(v).length)
 $('downloads').innerHTML='<a href="results.csv">下載全部成績 CSV ↓</a>'
 $('seed').onchange=$('round').onchange=()=>open(current.variant,$('seed').value,$('round').value,time,$('zoom').value)
 $('zoom').onchange=$('metric').onchange=()=>seek(time)
 $('play').onclick=toggle
 $('slider').oninput=()=>seek($('slider').value)
 $('world').onclick=e=>{
   if(!tri)return
   $('zoom').value=$('zoom').value==='-1'?Math.floor(3*e.offsetX/e.target.clientWidth)+3*Math.floor(3*e.offsetY/e.target.clientHeight):-1
   seek(time)
 }
 $('policies').onclick=$('history').onclick=e=>seek(current.n*e.offsetX/e.target.clientWidth)
 $('trend').onclick=e=>seek((e.offsetX/e.target.clientWidth*900-13)/874*current.n)
 $('share').onclick=async()=>{
   if(!tri)return
   seek(time)
   try{await navigator.clipboard.writeText(location.href);$('share').textContent='已複製'}catch{$('share').textContent='請複製網址'}
   setTimeout(()=>$('share').textContent='複製連結',1800)
 }
 $('toResults').onclick=()=>$('results').scrollIntoView()
 $('back').onclick=e=>{e.preventDefault();$('replay').scrollIntoView()}
 document.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b)return
   const k=b.dataset
   if(k.v){
     const goUp=b.closest('#results')
     open(k.v,current.seed,current.i,time,$('zoom').value)
     if(goUp)$('groups').scrollIntoView()
   }
   if(k.trigger){
     const r=rounds[Number(k.trigger)]
     open(r.variant,r.seed,r.i,r.gate.first,-1)
     $('replay').scrollIntoView()
   }
   if(k.look){
     const r=rounds[Number(k.look)]
     open(r.variant,r.seed,r.i,r.evidence.first,-1)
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
