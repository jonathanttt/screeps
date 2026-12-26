'use strict'
const $=id=>document.getElementById(id)
const num=n=>n==null?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:1})
const tick=t=>t?'T'+num(t):'—'
const opts=(k,s)=>'<option value="'+k+'">'+s+'</option>'
const table=(keys,rows)=>'<table><thead><tr>'+keys.map(k=>'<th scope="col">'+k+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(q=>'<td>'+q+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const groups={B:'V21.B 雙礦線',C:'V21.C 編排器',N:'N 自由競爭'}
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

function counterpart(r){
 return rounds.find(q=>q.variant===(r.variant==='C'?'B':'C')&&q.seed===r.seed&&q.i===r.i&&q.n===r.n&&who(r).room===who(q).room)
}
function groupScore(){
 const v=current.variant,rs=sample(v),pairs=sample('C').map(r=>[r,counterpart(r)]).filter(([,q])=>q)
 const count=k=>rs.filter(r=>ours(r)[k]>0).length
 $('lead').textContent=uniq(rounds.map(r=>r.seed)).length+' 張隨機地圖，'+(rounds.length-sample('N').length)+' 場三方輪換'+(sample('N').length?'，另加 '+sample('N').length+' 場自由競爭':'')+'。每局 '+num(current.n)+' tick。B、C 組由 V18.C 派追兵鎖定實驗方，V10 未被指定為目標。'
 $('groups').innerHTML=variants.map(groupBtn).join('')
 const cards=[['外採量勝過 V10',win(rs,'remoteHarvest')],['回運量勝過 V10',win(rs,'returned')],['升級點勝過 V10',win(rs,'upgrades')],['全場沒有受擊',rs.length-count('hitsTaken')]]
 $('cards').innerHTML=cards.map(([k,n])=>'<div><small>'+k+'</small><strong>'+n+' / '+rs.length+'</strong> '+num(100*n/rs.length)+'%<div class="bar"><i style="width:'+100*n/rs.length+'%"></i></div></div>').join('')
 $('compare').innerHTML=counterpart(current)?'<button data-v="'+counterpart(current).variant+'">同時間換看 '+name(counterpart(current).variant)+' →</button>':''
 $('basis').textContent=name(v)+' 的全場結果　·　'+(v==='N'?'沿用 V21.C，V18.C 不加派追兵。每張圖只取一個起點，換組時自動選到該席。':(v==='C'?'自主比較鄰房，依壓力判斷個別撤離，回家後重新派工。':'沿用上輪自行偵察雙礦組，遇到威脅整線避讓。')+' 零受擊也可能是沒有遇到追兵。')
 const total=(version,k,side)=>sum(pairs,arr=>who(arr[side],version).stats[k])
 const rows=[]
 for(const owner of ['V21.A','V10','V18.C']){
   const f=(k,i)=>total(owner,k,i)
   const a=f('upgrades',1),b=f('upgrades',0)
   const change=k=>signed(f(k,0)-f(k,1),k==='hitsTaken'?-1:1)
   rows.push([owner==='V21.A'?'我方':owner,num(a),num(b),signed(b-a),change('remoteHarvest'),change('returned'),change('hitsTaken')])
 }
 $('diff').innerHTML=pairs.length?'<p>配對 '+pairs.length+' 場相同地圖和起點，列出各方的累計變化。差額以換成 V21.C 後的合計扣除原本 V21.B 對局的合計。</p><div class="scroll">'+table(['玩家','B 場升級','C 場升級','升級差','外採差','回運差','受擊差'],rows)+'</div><p class="note">若對手升級或外採減少，可能與兩家同採、移動互相影響或轉移到別的礦區有關。無法把差額全部當成壓制收益。</p>':'對照場次仍在整理中。'
 const safety=variants.filter(k=>k!=='N').map(k=>{
  const set=sample(k),total=f=>num(sum(set,r=>ours(r)[f]||0))
  return [groupBtn(k),set.length,total('returned'),total('delivered'),total('upgrades'),set.filter(r=>ours(r).hitsTaken>0).length,total('hitsTaken')]
 })
 const cs=sample('C'),totalC=k=>num(sum(cs,r=>ours(r)[k]||0))
 $('safety').innerHTML='<h2>撤退後能否再投入生產？</h2><div class="scroll">'+table(['組別','場數','帶回主房','外採實卸','升級點','受擊場數','受擊次數'],safety)+'</div>'+
  '<p>有指定追兵的 V21.C 場次中，有 '+cs.filter(r=>ours(r).partial>0).length+' 場出現部分人撤、部分人繼續工作。撤回後改派 '+totalC('reassigned')+' 隻，其中 '+totalC('reused')+' 隻在主房完成至少一次作業。</p>'+
  '<p class="note">改派按每場不同單位計算，完成作業只計採收、移交或升級事件。撤離也可能因換房、訪客或召回而觸發。部分留守按同一 tick 計算，兩批人未必在同一房。外採實卸來自我方外勤的卸貨紀錄，和攜能跨回主房的時點不同。</p>'
 const extra=sample('N').map(r=>[r,counterpart(r)]).filter(([,q])=>q)
 $('neutral').innerHTML=extra.length?'<h2>不指定追兵時，V21.C 表現如何？</h2><p>每張地圖另取一個席位，以原版 V18.C 取代追擊版。每列對照相同地圖與起點，差額為 N 減 C。點選地圖跳到該場，再切換回 C 看同一時點。</p><div class="scroll">'+
   table(['地圖 · 起點','C 升級','N 升級','我方升級差','V10 升級差','實卸差','受擊差'],extra.map(([a,b])=>[
    '<button data-game="'+rounds.indexOf(a)+'">'+a.seed+' · '+seat(who(a))+' ↗</button>',num(ours(b).upgrades),num(ours(a).upgrades),signed(ours(a).upgrades-ours(b).upgrades),signed(rival(a).upgrades-rival(b).upgrades),signed(ours(a).delivered-ours(b).delivered),signed(ours(a).hitsTaken-ours(b).hitsTaken,-1)
   ]))+'</div><p class="note">追兵會消耗 V18.C 自己的能源與孵化時間。移除追兵也會改變三家的外採競爭，差額包含這些間接影響。</p>':''
 const splitTicks=uniq(rs.flatMap(r=>r.splits.map(f=>f.tick))).sort((a,b)=>a-b)
 const history=splitTicks.map(t=>{
   const samples=rs.map(r=>{const split=r.splits.find(f=>f.tick===t);return split?[who(r),who(r,'V10')].map(p=>split.scores[r.players.indexOf(p)]):null}).filter(Boolean)
   const wins=k=>samples.filter(([us,them])=>us[k]>them[k]).length+' / '+samples.length
   const balance=k=>signed(sum(samples,([us,them])=>us[k]-them[k]))
   return [jump(t,tick(t)),wins('remoteHarvest'),wins('returned'),wins('upgrades'),balance('remoteHarvest'),balance('returned'),balance('upgrades')]
 })
 $('splits').innerHTML='<p>'+name(v)+' 對照同局 V10。每列取截至該時點的累積數值，差額為我方合計扣除對手合計。點時間跳回這局。</p><div class="scroll">'+table(['時間','外採勝','回運勝','升級勝','外採差','回運差','升級差'],history)+'</div>'
 $('evidence').innerHTML=table(['地圖 · 起點','同房外採 tick','同礦外採 tick','競爭加分快照','首次觀察'],rs.map(r=>{
   const e=r.evidence||{}
   const link=e.first?'<button data-look="'+rounds.indexOf(r)+'">'+tick(e.first)+' ↗</button>':'—'
   return [r.seed+' · '+seat(who(r)),num(e.overlap),num(e.same),v==='B'?'—':num(e.bonus),link]
 }))
 const phases=[0,4000,6000,9000,12000]
 const flow=(r,t,k)=>t?r.splits.find(f=>f.tick===t).scores[r.players.indexOf(who(r))][k]:0
 const diff=(r,a,b,k)=>flow(r,b,k)-flow(r,a,k)
 const parts=phases.slice(1).map((t,i)=>{
   const from=phases[i],earn=(idx,k)=>sum(pairs,q=>diff(q[idx],from,t,k))
   const ahead=pairs.filter(([c,b])=>diff(c,from,t,'upgrades')>diff(b,from,t,'upgrades')).length
   return [jump(t,tick(from+1)+' – '+tick(t)),num(earn(1,'upgrades')),num(earn(0,'upgrades')),signed(earn(0,'upgrades')-earn(1,'upgrades')),ahead+' / '+pairs.length,signed(earn(0,'delivered')-earn(1,'delivered')),signed(earn(0,'hitsTaken')-earn(1,'hitsTaken'),-1)]
 })
 $('phases').innerHTML=pairs.length?'<h2>兩版的差距從哪一段開始？</h2><p>只比較 B 與 C 的同圖同席配對。每列統計該段新增值，差額為 C 減 B。兩次追兵預定從 T4,000、T8,200 開始孵化，各局實際接觸時間不同。點時間可跳到該段結束。</p><div class="scroll">'+table(['時段','B 新增升級','C 新增升級','升級差','C 升級領先場數','實卸差','受擊差'],parts)+'</div>':''
 $('caseTitle').textContent=name(v)+'　逐場對照'
 $('games').innerHTML=table(['地圖 · 起點','外採房','外採','回運','升級','對 V10 升級差','受擊','切換','改派作業'],rs.map(r=>{
   const s=ours(r)
   return ['<button data-game="'+rounds.indexOf(r)+'" aria-pressed="'+(r===current)+'">'+r.seed+' · '+seat(who(r))+' ↗</button>',Object.keys(s.rooms||{}).filter(k=>s.rooms[k]>0).join('、')||'—',num(s.remoteHarvest),num(s.returned),num(s.upgrades),signed(s.upgrades-rival(r).upgrades),num(s.hitsTaken),num(s.switches),v!=='B'?num(s.reused):'—']
 }))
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
     if(role==='raider'){
       const d=all?1.38:.85
       c.strokeStyle='#ff6450';c.lineWidth=all?.52:.23;c.strokeRect(x-d,y-d,2*d,2*d)
     }
   }
   if(selected){
     c.strokeStyle='#79e6bf';c.lineWidth=all?.52:.26;c.strokeRect(-.17,-.17,49.34,49.34)
   }
   if(all){
     const tag=owner>=0?room+' · '+(current.players[owner].version==='V21.A'?(current.variant==='N'?'V21.C':'V21.'+current.variant):current.players[owner].version):selected?room+' · 目標':room
     c.font='bold 2.8px system-ui';c.lineWidth=.6;c.strokeStyle='#08111d';c.strokeText(tag,1,2.75)
     c.fillStyle=selected?'#79e6bf':ink(owner);c.fillText(tag,1,2.75)
   }
 })
}
function trend(){
 const el=$('trend'),c=el.getContext('2d'),w=el.width,h=el.height,k=$('metric').value
 const value=s=>k==='home'?s.harvest-s.remoteHarvest:s[k]||0
 const frames=tri.frames,peak=Math.max(1,...frames.flatMap(f=>f.scores.map(value)))
 const x=t=>13+(w-26)*t/current.n,y=v=>h-14-(h-36)*v/peak
 c.clearRect(0,0,w,h)
 c.lineWidth=2;c.strokeStyle='#2f4657'
 for(const t of [0,.5,1]){
   c.beginPath();c.moveTo(13,y(peak*t));c.lineTo(w-13,y(peak*t));c.stroke()
 }
 c.font='26px system-ui';c.fillStyle='#b8c9d6';c.fillText(num(peak),18,50)
 current.players.forEach((p,i)=>{
   if(k==='delivered'&&p.version!=='V21.A')return
   c.strokeStyle=ink(i);c.lineWidth=4;c.beginPath()
   for(const f of frames)c.lineTo(x(f.tick),y(value(f.scores[i])))
   c.stroke()
 })
 for(const launch of [4000,8200]){
   if(current.variant==='N'||launch>current.n)continue
   c.strokeStyle='#ff917da0';c.lineWidth=2;c.setLineDash([6,5]);c.beginPath();c.moveTo(x(launch),0);c.lineTo(x(launch),h);c.stroke();c.setLineDash([])
 }
 c.strokeStyle='#fff9';c.lineWidth=2;c.beginPath();c.moveTo(x(time),0);c.lineTo(x(time),h);c.stroke()
}

const why={baseline:'雙礦組沿用原本的礦線選擇',explore:'仍在偵察，暫無可投資的礦線',income:'依預期收益維持目前目標',contest:'對手已採礦，優先爭取還能採到的能源',protect:'保留原線，暫不轉投其他礦區',redirect:'其他礦線的預估優勢超過轉線成本',cooldown:'剛投入新礦線，持續觀測回運',recall:'暫停外採並召回外勤'}
const reasons={unknown:'無法保證安全撤離',near:'追兵過近',slow:'單位移速慢，來不及離開',cutoff:'撤退路線可能被攔截',closing:'追兵正在靠近',recall:'全線召回',blocked:'礦線暫停',switch:'更換礦線'}
const jobs={evacuate:'撤回',park:'待命',harvest:'採礦',supply:'補給',pickup:'撿拾',upgrade:'升級',unload:'卸貨'}
const stats=arr=>'<div class="stats">'+arr.map(([key,v])=>'<div><small>'+key+'</small><strong>'+num(v)+'</strong></div>').join('')+'</div>'
const roomButton=room=>'<button data-room="'+tri.rooms.indexOf(room)+'">'+room+' ↗</button>'
const tones=['#92e4c8','#8ab9f9','#fcb76f','#b999f9','#99cf73','#dfa8bd','#86c8ce','#ff9977','#f5e9a5']
const targetColor=name=>tones[tri.rooms.indexOf(name)]||'#344150'
function historyBar(){
 const el=$('history'),c=el.getContext('2d'),w=el.width
 const x=t=>Math.round(t*w/current.n)
 c.clearRect(0,0,w,el.height)
 tri.frames.forEach((f,i)=>{
   c.fillStyle=targetColor(f.choice?.target)
   c.fillRect(x(f.tick),0,Math.max(1,x(tri.frames[i+1]?.tick||current.n)-x(f.tick)),el.height)
 })
 c.fillStyle='#06101a';c.fillRect(x(time)-4,0,9,el.height)
 c.fillStyle='white';c.fillRect(x(time)-1,0,3,el.height)
}
function decision(){
 const player=current.players.indexOf(who(current)),s=frame.scores[player]
 const d=frame.choice||{},r=frame.retreat||{}
 const items=frame.creeps.filter(c=>c[0]===player&&c[6])
 const duties=Object.entries(jobs).map(([k,v])=>[v,items.filter(c=>c[6]===k).length]).filter(([,q])=>q>0)
 const baseline=current.variant==='B'
 const focus=$('decision')
 $('choices').hidden=baseline
 if(!baseline){
   const rows=(d.options||[]).map(o=>[roomButton(o.name)+(o.name===d.target?' <b class="mint">採用</b>':''),num(o.score),num(o.steps),num(o.remaining),num(o.pressure),num(o.denial),num(o.net),num(o.rate),num(o.age)])
   $('candidates').innerHTML=rows.length?table(['候選房','總分','步數','剩餘能源','對手採收','競爭加分','預估淨回報','實卸 / tick','情報距今'],rows):'<p class="empty">這張快照沒有可評分的候選礦線。</p>'
 }
 const last=(tri.events||[]).findLast(e=>e.tick<=frame.tick&&e.retreat?.started)
 let detail=''
 if(last){
   const z=last.retreat
   detail='<p class="note">最近一次撤離　'+tick(last.tick)+' · '+(z.room?z.room+' · ':'')+(reasons[z.reason]||'收到撤離指令')+'。'+
      (z.range!=null?'相距 '+z.range+' 格，預估離境 '+num(z.eta)+' tick，時間餘裕 '+num(z.margin)+' tick。':'')+'</p>'
 }
 focus.innerHTML='<div class="'+(d.target?'spot':'')+'"><div class="top"><h3>外採目標</h3>'+(d.target?roomButton(d.target):'<small>未設定</small>')+'</div>'+
   '<p>'+(d.reason==='baseline'&&!baseline?'等待外採調度評估':why[d.reason]||'等待礦線觀測')+'</p>'+
   (baseline?stats([['外採量',s.remoteHarvest],['外採實卸',s.delivered],['受擊次數',s.hitsTaken]]):
    stats([['對手採收',d.pressure],['剩餘能源',d.target?d.remaining:null],['實卸 / tick',d.target?d.rate:null],['預估淨回報',d.target?d.net:null]]))+
    (!baseline?'<p class="note">對手採收為最近約 120 tick 可觀測到的採量。剩餘量依上次視野，淨回報是礦線估計值。</p>':'')+'</div>'+
    '<div class="'+(r.active?'hot':'')+'"><div class="top"><h3>個別撤離與派工</h3>'+roomButton(seat(who(current)))+'</div>'+
    (baseline?'<p>V21.B 遇到武裝威脅時整線避讓，未啟用個別改派。</p>':
      '<p>'+(r.active?'撤離中 '+r.active+' 隻，另有 '+r.working+' 隻受威脅但繼續執勤。':r.working?'有追兵，仍有 '+r.working+' 隻維持外勤。':'目前沒有外勤正從房外撤回。')+'</p>'+
      stats([['累計改派',s.reassigned],['完成作業',s.reused],['再採能源',s.reharvest],['再升級點',s.reupgrade]])+
      (duties.length?'<p class="note">當前任務　'+duties.map(a=>a.join(' ')).join(' · ')+'</p>':'')+detail)+'</div>'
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
     '<small>'+(q<0?'所有外房':tri.rooms[q])+'　礦工 '+count('m','rm')+'　運輸車 '+count('c','rc')+'　攜能 '+num(field.reduce((n,c)=>n+c[5],0))+'</small><div class="numbers">'+numbers.map(([k,v])=>'<div><small>'+k+'</small><strong>'+num(v)+'</strong></div>').join('')+'</div></div>'
  }).join('')
}
function events(){
 const r=current,s=who(r).milestones
 const names=uniq(tri.frames.map(f=>f.choice?.target||null))
 $('historyKey').innerHTML=names.map(n=>'<button data-room="'+tri.rooms.indexOf(n)+'"><span style="color:'+targetColor(n)+'">■</span> '+(n||'未設定')+'</button>').join('')
 const raider=tri.frames.find(f=>f.creeps.some(c=>c[4]==='raider'))
 const tags=[['我方首採外礦',s.remote],['首次換房',s.switch],['追兵快照',raider?.tick],['第二波快照',tri.frames.find(f=>f.tick>=8200&&f.creeps.some(c=>c[4]==='raider'))?.tick],['首次撤離',s.retreat],['部分留守',s.partial],['我方受擊',s.hit],['首次改派',s.reassign],['改派作業',s.reuse]].filter(a=>a[1]).sort((a,b)=>a[1]-b[1])
 const list=(tri.events||[]).filter(e=>e.retreat?.started||e.retreat?.resumed||e.reason==='redirect')
 const menu=list.length?'<label>行動紀錄 <select id="jumpMenu"><option value="">選擇時間</option>'+list.map(e=>{
   const a=e.retreat
   const action=a?.started?'撤離 '+a.started+' 隻 · '+(reasons[a.reason]||'撤回'):a?.resumed?'復派 '+a.resumed+' 隻':'轉往 '+e.target
   return opts(e.tick,tick(e.tick)+' · '+action)
 }).join('')+'</select></label>':''
 $('marks').innerHTML=jump(1,'開局')+tags.map(([k,v])=>jump(v,tick(v)+' '+k)).join('')+jump(r.n,'終局')+menu
 if($('jumpMenu'))$('jumpMenu').onchange=e=>{if(e.target.value)jumpTo(+e.target.value);e.target.value=''}
 const turns=list.filter(e=>e.reason==='redirect')
 $('turns').hidden=!turns.length
 $('turnList').innerHTML=table(['決策時間','前一快照','原目標','原線評分','下一快照','轉往','新線評分'],turns.map(e=>{
   const before=tri.frames.findLast(f=>f.tick<e.tick),after=tri.frames.find(f=>f.tick>=e.tick)
   const score=after?.choice?.options?.find(o=>o.name===e.target)?.score
   return [tick(e.tick),jump(before.tick,tick(before.tick)),before.choice?.target||'—',num(before.choice?.score),jump(after.tick,tick(after.tick)),e.target||'—',num(score)]
 }))
 const milestones=['cross','remote','firstReturn','rcl2','rcl3','rcl4','rcl5','reserve','attack','hit']
 $('timing').innerHTML=table(['本場里程碑','首次跨房','首次外採','首次回運','RCL 2','RCL 3','RCL 4','RCL 5','首次預約','首次攻擊','首次受擊'],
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
 $('error').textContent='回放載入失敗，請重新整理或改用新版瀏覽器。'+e.message
}
async function open(v,seed,i,t=4000,focus=-1){
 pause()
 const n=++token
 document.body.setAttribute('aria-busy','true')
 try{
   tri=null
   $('error').textContent=''
   $('replay').style.opacity='.55'
   if(!variants.includes(v))v=variants.includes('C')?'C':variants[0]
   const rs=sample(v)
   if(!rs.some(r=>r.seed===Number(seed)))seed=rs[0].seed
   const onMap=rs.filter(r=>r.seed===Number(seed))
   current=onMap.find(r=>r.i===Number(i))||onMap[0]
   $('seed').innerHTML=uniq(rs.map(r=>r.seed)).map(q=>opts(q,q)).join('')
   $('seed').value=current.seed
   $('round').innerHTML=onMap.map(q=>opts(q.i,seat(who(q))+' · 輪換 '+(q.i+1))).join('')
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
 $('downloads').innerHTML='<a href="results.csv">下載完整成績 CSV ↓</a>'
 $('seed').onchange=$('round').onchange=()=>open(current.variant,$('seed').value,$('round').value,time,$('zoom').value)
 $('zoom').onchange=$('metric').onchange=()=>seek(time)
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
 $('back').onclick=e=>{e.preventDefault();$('replay').scrollIntoView()}
 document.addEventListener('click',e=>{
   const b=e.target,k=b.dataset
   if(k.v){
     const goUp=b.closest('#results')
     open(k.v,current.seed,current.i,time,$('zoom').value)
     if(goUp)$('groups').scrollIntoView()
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
