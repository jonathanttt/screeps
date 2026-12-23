'use strict'
const $=id=>document.getElementById(id)
const fmt=(n,d=1)=>n==null?'—':n.toLocaleString('en-US',{maximumFractionDigits:d})
const at=t=>'T'+fmt(t,0)
const signed=(n,d=1)=>(n>0?'+':'')+fmt(n,d)
const pct=n=>n==null?'—':n>=19.995&&n<20?'＜20%':signed(n,2)+'%'
const seeds=[717435,506978,673934]
const cases={none:['無額外追兵','僅原有行為'],standard:['標準','每 1,600 tick'],strong:['加壓','每 800 tick']}
const modes=Object.keys(cases)
const colors={'V18.C':'#ffc574','V21.A':'#78e8bf','V10':'#87baff'}
const roomName=i=>'W'+(3-i%3)+'N'+(3-Math.floor(i/3))
const homeTag=r=>r.variant
const index=(r,v='V21.A')=>r.players.findIndex(q=>q.version===v)
const order=r=>['V21.A','V10','V18.C'].map(v=>index(r,v))
const value=(s,l)=>s.upgrades+l.liquid+(l.creepValue+l.spawningValue+l.builtValue)/2
const score=(r,f=null)=>order(r).map(i=>value(f?f.scores[i]:r.players[i].stats,(f||r).ledger[i]))
function evaluate([a,b,c]){
 const goal=Math.max(Math.ceil(b*12/5)/2,c+.5)
 const change=b>0?(a-b)*100/b:null
 return {a,b,c,goal,change,third:a>c,vs:a*5>=b*6,pass:a>=goal,missing:Math.max(0,goal-a)}
}
const label=(r,i)=>i===index(r)?r.variant:r.players[i].version
const option=(n,title)=>'<option value="'+n+'">'+title+'</option>'
const table=(head,rows)=>'<table><thead><tr>'+head.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
let rounds=[],variants=[],current,tri,frame,time=1,token=0,playId=0
const get=(variant,seed,pressureCase)=>rounds.find(r=>r.variant===variant&&r.seed===Number(seed)&&r.pressureCase===pressureCase)
const title=r=>[r.variant,r.seed,cases[r.pressureCase][0]].join('　·　')
const target=m=>m.pass?'雙達標':'差 '+fmt(m.missing)
function paired(seed,pressure){
 const a=get('Block',seed,pressure),b=get('Scout',seed,pressure)
 $('trade').hidden=!(a&&b)
 if(!a||!b)return
 const [k,v]=order(a),[s,w]=order(b)
 const rows=a.splits.map(x=>{
   const y=b.splits.find(z=>z.tick===x.tick)
   const [own,ten]=score(a,x),[base,other]=score(b,y)
   const p=own-base,q=ten-other
   return [at(x.tick),signed(p),signed(q),signed(p-q),signed(x.scores[k].returned-y.scores[s].returned),signed(x.scores[v].returned-y.scores[w].returned)]
 })
 $('paired').innerHTML=table(['時間','我方總值 Δ','V10 總值 Δ','領先差變化','我方外運 Δ','V10 外運 Δ'],rows)
 const cash=a.account.sides[k],n=cash.raidCount+cash.escortCount
 const [own,ten]=score(a),[base,other]=score(b)
 $('explain').textContent='共造 '+n+' 隻攔截兵，成本 '+fmt(cash.raidCost+cash.escortCost)+'。終局我方 '+signed(own-base)+'，V10 '+signed(ten-other)+'，雙方分差 '+signed((own-ten)-(base-other))+'。'
}
function compare(){
 $('cross').hidden=variants.length<2
 const seed=$('seed').value,pressure=$('mode').value
 paired(seed,pressure)
 const cells=variants.map(v=>{
   const r=get(v,seed,pressure)
   if(!r)return [v,'待測','—','—','—','—','—']
   const m=evaluate(score(r))
   return ['<button data-match="'+rounds.indexOf(r)+'">'+v+' ↗</button>',fmt(m.a),fmt(m.b),fmt(m.c),pct(m.change),signed(m.a-m.c),target(m)]
 })
 $('compared').innerHTML=table(['策略','總值','V10','V18.C','對 V10','對第三家','雙達標'],cells)
}
function matrix(v){
 $('variant').value=v
 if(current){$('seed').value=current.seed;$('mode').value=current.pressureCase}
 compare()
 const rows=rounds.filter(r=>r.variant===v)
 const results=rows.map(r=>evaluate(score(r)))
 const count=k=>results.filter(x=>x[k]).length
 const complete=results.length
 const raids=rows.reduce((n,r)=>n+r.orders.filter(o=>o.tag==='raid').length,0)
 const notes={
   K:'K 只在中立區交戰，依復產收益、護航估值、換線代價及接班回報安排支出。',
   Kplus:'Kplus 延續 K 的中立區交戰限制，調整主房溢料回收、擴車與建造時機。',
   Press:'Press 經濟 + 主房偵察。它先偵察對手主房，發現安全模式、可射擊的塔或武裝威脅就撤回。'+(raids?'目前已結算對局有 '+raids+' 筆追兵訂單。':'目前已結算的對局未達軍事介入條件，沒有派出追兵。'),
   Scout:'Scout 和 Block 使用同一套經濟及偵察邏輯，僅停用攔截兵訂單。用來量化派兵的收益與代價。',
   Block:'Block 先保主房礦工、搬運與接班，再看中立房的敵方人流和威脅，最多同時維持四隻遠程攔截兵。'
 }
 $('rule').textContent=Object.hasOwn(notes,v)?notes[v]:'以相同地圖和起點比較本機策略。勝負包含其他兩家的反應。'
 $('totals').innerHTML=[['已結算',complete+' / 9'],['領先 V10 ≥ 20%',complete?count('vs')+' / '+complete:'—'],['勝過第三家',complete?count('third')+' / '+complete:'—'],['同時達標',count('pass')+' / 9']].map(([name,val],i)=>'<div><small>'+name+'</small><strong'+(i===3?' class="mint"':'')+'>'+val+'</strong></div>').join('')
 $('verdict').textContent=!complete?'尚無已結算的對局':complete<9?'尚有 '+(9-complete)+' 場待測，已完成 '+count('pass')+' 場雙達標':count('pass')===9?'九場都達標，仍需新地圖交叉驗證':'九場中有 '+count('pass')+' 場達標，尚未全數過關'
 const grid=['<span class="corner">地圖</span>',...modes.map(m=>'<div class="col"><b>'+cases[m][0]+'</b><small>'+cases[m][1]+'</small></div>')]
 const details=[]
 for(const seed of seeds){
   const base=rows.find(r=>r.seed===seed)
   grid.push('<div class="seed"><b>'+seed+'</b>'+(base?'<small>主房 '+roomName(base.players[index(base)].room)+'</small>':'')+'</div>')
   for(const mode of modes){
     const r=get(v,seed,mode)
     if(!r){grid.push('<div class="tile pending"><b>待測</b><small>未計入勝負</small></div>');continue}
     const m=evaluate(score(r)),lead=pct(m.change)
     const third=m.third?'勝第三家':m.a===m.c?'與第三家平手':'負第三家'
     const mood=m.vs?'mint':m.a>=m.b?'gold':'red'
     grid.push('<button aria-current="'+(r===current)+'" data-match="'+rounds.indexOf(r)+'" class="tile'+(m.pass?' pass':'')+'">'+
       '<strong class="'+mood+'">'+lead+'</strong><small>'+third+'</small><small class="'+(m.pass?'mint':'')+'">'+target(m)+'</small></button>')
     details.push([seed,cases[mode][0],fmt(m.a),fmt(m.b),fmt(m.c),fmt(m.goal),target(m)])
   }
 }
 $('weights').innerHTML=table(['資產權重','最低領先幅度','最低那場','雙達標'],[0,.25,.5,1].map(w=>{
   if(!rows.length)return [w,'—','—','—']
   const scores=rows.map(r=>({r,...evaluate(order(r).map(i=>{
     const l=r.ledger[i]
     return r.players[i].stats.upgrades+l.liquid+w*(l.creepValue+l.spawningValue+l.builtValue)
   }))})).sort((a,b)=>a.change-b.change)
   const low=scores[0]
   return [w===.5?'0.5（固定）':w,pct(low.change),low.r.seed+' '+cases[low.r.pressureCase][0],scores.filter(x=>x.third&&x.vs).length+' / '+rows.length]
 }))
 $('grid').innerHTML=grid.join('')
 $('scores').innerHTML=table(['地圖','壓力',v,'V10','V18.C','最低達標值','雙達標'],details)
}
const cache=new Map()
async function read(r){
 if(cache.has(r.file))return cache.get(r.file)
 const response=await fetch(r.file)
 if(!response.ok)throw Error('無法取得 '+r.file)
 const buf=await response.arrayBuffer()
 if(r.sha){
   const hex=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buf))].map(n=>n.toString(16).padStart(2,'0')).join('')
   if(hex!==r.sha)throw Error('回放檔案校驗失敗')
 }
 const scene=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
 if(scene.seed!==r.seed||scene.frames.at(-1)?.tick!==r.n)throw Error('地圖或比賽時間不符')
 if(cache.size>=2)cache.delete(cache.keys().next().value)
 cache.set(r.file,scene)
 return scene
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
     if(role==='raider'||role==='strike'||tag==='raid'){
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
function metric(f,i,field){
 const s=f.scores[i],c=f.cost[i]
 if(field==='score')return value(s,f.ledger[i])
 if(field==='spawn')return c.spawn
 if(field==='arms')return (f.account.sides[i].raidCost||0)+(f.account.sides[i].escortCost||0)
 if(field==='home')return s.harvest-s.remoteHarvest
 return s[field]
}
function drawTrend(){
 const el=$('trend'),ctx=el.getContext('2d'),field=$('metric').value,w=el.width,h=el.height
 const frames=tri.frames
 const paths=order(current).map(i=>({color:ink(i),values:frames.map(f=>metric(f,i,field))}))
 if(field==='score')paths.push({color:'#d4b1ff',values:frames.map(f=>evaluate(score(current,f)).goal),dash:true})
 const peak=Math.max(1,...paths.flatMap(p=>p.values))
 const x=t=>14+(w-28)*t/current.n,y=v=>h-14-v*(h-48)/peak
 ctx.clearRect(0,0,w,h)
 ctx.lineWidth=2;ctx.strokeStyle='#344a60'
 for(const v of [0,.5,1]){ctx.beginPath();ctx.moveTo(14,y(peak*v));ctx.lineTo(w-14,y(peak*v));ctx.stroke()}
 for(const p of paths){
   ctx.strokeStyle=p.color;ctx.lineWidth=4;ctx.beginPath()
   ctx.setLineDash(p.dash?[13,8]:[])
   frames.forEach((f,n)=>ctx.lineTo(x(f.tick),y(p.values[n])))
   ctx.stroke()
 }
 ctx.setLineDash([])
 ctx.beginPath();ctx.moveTo(x(time),0);ctx.lineTo(x(time),h);ctx.strokeStyle='#ffffff99';ctx.lineWidth=3;ctx.stroke()
 ctx.font='26px system-ui';ctx.fillStyle='#bcd3e7';ctx.fillText(fmt(peak),16,27)
 $('legend').textContent=field==='score'?'紫色虛線為當刻最低達標值，最終依 T20,000 判定。點走勢跳轉。':'按玩家顏色顯示累計值。點走勢跳轉。'
}
const action=(t,title,room=-1)=>'<button data-t="'+t+'" data-room="'+room+'">'+title+'</button>'
function combat(){
 const v=index(current,'V10')
 const miners=frame.creeps.filter(c=>c[0]===v&&c[1]!==current.players[v].room&&c[4]==='m').length
 const past=tri.frames[Math.max(0,tri.frames.indexOf(frame)-10)]
 $('field').textContent='V10 外房礦工 '+miners+' 隻，過去 '+fmt(frame.tick-past.tick)+' tick 外採 '+fmt(frame.scores[v].remoteHarvest-past.scores[v].remoteHarvest)+'。失去 WORK 或 CARRY 的單位可能仍有生命，死亡數無法量出停工時間。'
 const impacts=[]
 for(const i of order(current))for(const j of order(current)){
   const hit=frame.account.combat[i][j]
   if(i===j||!hit.first)continue
   impacts.push([label(current,i)+' → '+label(current,j),action(hit.first,at(hit.first)),
     fmt(hit.strikes),fmt(hit.counters),fmt(hit.damage),fmt(hit.hpLoss),fmt(hit.deathEvents)])
 }
 $('hits').innerHTML=impacts.length?table(['攻擊方向','首次','攻擊數','其中反擊','事件傷害','扣血','死亡事件'],impacts):'<p class="note legend">此刻尚無交火紀錄。</p>'
}
function render(){
 const indexFrame=Math.floor(time/50)
 frame=tri.frames[indexFrame]||tri.frames.at(-1)
 const m=evaluate(score(current,frame))
 $('clock').textContent=at(time)+' / '+fmt(current.n)
 $('slider').value=time
 $('record').textContent='快照 '+at(frame.tick)+'　對 V10 '+pct(m.change)+'　對第三家 '+signed(m.a-m.c)+'　此刻門檻 '+fmt(m.goal)
 const items=order(current).map(i=>{
   const s=frame.scores[i]
   const cells=[['總值',value(s,frame.ledger[i])],['主採',s.harvest-s.remoteHarvest],['回運',s.returned],['升級',s.upgrades]]
   return '<div class="side"><div class="top"><b style="color:'+ink(i)+'">'+label(current,i)+'</b><small>'+tri.rooms[current.players[i].room]+'　RCL '+s.rcl+'　人口 '+s.alive+'</small></div><div class="numbers">'+
      cells.map(([a,b])=>'<div><small>'+a+'</small><strong>'+fmt(b)+'</strong></div>').join('')+'</div></div>'
 })
 $('ranking').innerHTML=items.join('')
 $('breakdown').textContent=at(frame.tick)+' 的收支與交戰'
 $('flows').innerHTML=table(['玩家','主採','外採','回運','孵化','建造','升級','追兵數','護衛數','作戰支出','受擊次數'],order(current).map(i=>{
   const s=frame.scores[i],c=frame.cost[i],a=frame.account.sides[i]
   return [label(current,i),...[s.harvest-s.remoteHarvest,s.remoteHarvest,s.returned,c.spawn,c.build,s.upgrades,a.raidCount,a.escortCount,metric(frame,i,'arms'),s.hitsTaken].map(n=>fmt(n))]
 }))
 combat()
 drawMap()
 drawTrend()
}
function hash(){
 if(current&&tri)history.replaceState(null,'','#'+[current.variant,current.seed,current.pressureCase,time,$('zoom').value].join('/'))
}
function pause(){
 if(playId)cancelAnimationFrame(playId)
 playId=0
 $('play').textContent='播放'
}
function seek(t){
 if(!tri)return
 pause()
 time=Math.max(1,Math.min(current.n,Math.round(t)||1))
 render();hash()
}
function play(){
 if(!tri)return
 if(playId){seek(time);return}
 if(time>=current.n)time=1
 $('play').textContent='暫停'
 let stamp=performance.now(),start=time
 function step(now){
   const next=Math.min(current.n,Math.floor(start+(now-stamp)*Number($('speed').value)/1000))
   if(next>=current.n){seek(next);return}
   if(next!==time){
     const redrawn=Math.floor(next/50)!==Math.floor(time/50)
     time=next
     if(redrawn)render()
     else{$('slider').value=time;$('clock').textContent=at(time)+' / '+fmt(current.n)}
   }
   playId=requestAnimationFrame(step)
 }
 playId=requestAnimationFrame(step)
}
function marks(){
 const us=index(current),milestones=current.players[us].milestones||{}
 const orders=current.orders||[]
 const point=(n,title)=>[Math.min(current.n,n?Math.ceil(n/50)*50:0),title]
 const tags=[[1,'開局'],point(milestones.remote,'外採'),point(milestones.firstReturn,'回運'),point(milestones.hit,'首次受擊'),
   point(orders.find(o=>o.tag==='raid')?.tick,'造追兵'),point(orders.find(o=>o.tag==='escort')?.tick,'造護衛'),
   point(milestones.rcl3,'RCL 3'),point(milestones.rcl4,'RCL 4'),[10000,'中場'],[current.n,'終局']]
 const firstContact=tri.frames.at(-1).account.combat[us]
 for(const i of order(current).slice(1)){
   const victim=label(current,i)
   tags.push(point(firstContact[i].first,'首次攻擊 '+victim))
   const room=current.players[i].room
   const contact=tri.frames.find(f=>f.creeps.some(c=>c[0]===us&&c[1]===room&&(c[4]==='strike'||c[4]==='raider'||c[7]==='raid')))
   if(contact)tags.push([contact.tick,'追兵進入 '+victim+' 主房',room])
 }
 const labels={raid:'追兵',recon:'偵察',escort:'護衛'}
 $('orders').innerHTML=orders.length?table(['孵化時間','角色','能源','派往','房主'],orders.map(o=>{
   const room=tri.rooms.indexOf(o.target)
   const side=current.players.findIndex(p=>p.room===room)
   return [action(o.tick,at(o.tick),room),labels[o.tag]||o.tag,fmt(o.cost),o.target||'—',side<0?'中立區':label(current,side)]
 })):'<p class="note legend">本場沒有特殊訂單。</p>'
 $('marks').innerHTML=tags.filter(([t])=>t).sort((a,b)=>a[0]-b[0]).map(([t,title,room])=>action(t,title+' '+at(t),room)).join('')
}
async function show(r,t=10000,focus=-1,scroll=false){
 const id=++token
 pause();current=r;tri=null
 matrix(r.variant)
 $('title').textContent=title(r)
 $('record').textContent=''
 $('load').textContent='正在載入回放…'
 $('replay').hidden=false
 $('replay').setAttribute('aria-busy','true')
 if(scroll)$('replay').scrollIntoView()
 try{
   const scene=await read(r)
   if(id!==token)return
   tri=scene
   $('viewer').hidden=false
   $('load').textContent=''
   $('zoom').innerHTML=option(-1,'九宮格')+tri.rooms.map((name,i)=>option(i,name)).join('')
   $('zoom').value=tri.rooms[+focus]?focus:-1
   $('slider').max=r.n
   marks();seek(t)
 }catch(e){
   if(id!==token)return
   tri=null
   $('viewer').hidden=true
   $('load').textContent='無法播放。'+e.message
 }finally{
   if(id===token)$('replay').setAttribute('aria-busy','false')
 }
}
function select(v,seed,pressure,t,focus,scroll){
 const r=get(v,seed,pressure)||get(v,seeds[0],'standard')||rounds.find(r=>r.variant===v)
 if(r)return show(r,t,focus,scroll)
 token++
 pause();tri=null;current=null
 $('replay').hidden=true
 matrix(v)
 history.replaceState(null,'','#'+v)
}
function route(){
 const [v,s,p,t,z]=location.hash.slice(1).split('/')
 if(['matrix','cross','combat','replay'].includes(v)&&current)return
 const shown=select(variants.includes(v)?v:variants[0],s,p,t,z,!!get(v,s,p))
 if(['matrix','cross','combat','replay'].includes(v))Promise.resolve(shown).then(()=>$(v).scrollIntoView())
}
async function init(){
 const response=await fetch('manifest.json')
 if(!response.ok)throw Error('成績清單暫時無法讀取')
 const data=await response.json()
 const known=new Set()
 rounds=data.rounds.filter(r=>r.n===20000&&r.file&&r.ledger&&r.players)
 for(const r of rounds){
   const key=[r.variant,r.seed,r.pressureCase].join('/')
   if(known.has(key)||!/^[a-zA-Z0-9_.-]+$/.test(r.variant)||!seeds.includes(r.seed)||!modes.includes(r.pressureCase)||
      order(r).includes(-1)||!score(r).every(Number.isFinite))throw Error('成績資料無法核對')
   known.add(key)
 }
 variants=[...new Set(rounds.map(r=>r.variant))].sort((a,b)=>Number(b==='Block')-Number(a==='Block'))
 $('variant').innerHTML=variants.map(v=>option(v,({Press:'Press 主房偵察',K:'K 原版',Scout:'Scout 只偵察',Block:'Block 攔截'}[v]||v))).join('')
 $('variant').disabled=variants.length<2
 $('variant').onchange=()=>select($('variant').value,current?.seed,current?.pressureCase,time,$('zoom').value)
 $('seed').innerHTML=seeds.map(s=>option(s,s)).join('')
 $('mode').innerHTML=modes.map(m=>option(m,cases[m][0])).join('')
 $('mode').onchange=$('seed').onchange=compare
 $('grid').onclick=$('compared').onclick=e=>{
    const b=e.target.closest('button[data-match]')
    if(b)show(rounds[+b.dataset.match],20000,-1,true)
 }
 $('marks').onclick=$('hits').onclick=$('orders').onclick=e=>{
   const b=e.target.closest('button[data-t]')
   if(!b||!tri)return
   if(+b.dataset.room>=0)$('zoom').value=b.dataset.room
   else if(b.closest('#hits,#orders'))$('zoom').value=-1
   seek(+b.dataset.t===1?1:Math.ceil(+b.dataset.t/50)*50)
   $('replay').scrollIntoView()
 }
 $('play').onclick=play
 $('speed').onchange=()=>{if(playId){pause();play()}}
 $('slider').oninput=()=>seek(+$('slider').value)
 $('metric').onchange=$('zoom').onchange=()=>seek(time)
 $('trend').onclick=e=>{if(tri)seek(current.n*(e.offsetX/e.target.clientWidth*900-14)/872)}
 $('world').onclick=e=>{
    if(!tri)return
    $('zoom').value=$('zoom').value==='-1'?Math.floor(3*e.offsetX/e.target.clientWidth)+3*Math.floor(3*e.offsetY/e.target.clientHeight):-1
    seek(time)
 }
 $('share').onclick=async()=>{
   if(!tri)return
   seek(time)
   try{await navigator.clipboard.writeText(location.href);$('share').textContent='已複製'}
   catch{$('share').textContent='請複製網址'}
   setTimeout(()=>$('share').textContent='複製連結',1700)
 }
 document.addEventListener('keydown',e=>{
   if(!tri||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('select,input,textarea,[contenteditable]'))return
   if(e.code==='Space'&&!e.target.closest('a,button,summary')){e.preventDefault();if(!e.repeat)play()}
   if(['ArrowLeft','ArrowRight'].includes(e.key)){
     e.preventDefault()
     const step=e.shiftKey?500:50
     seek(e.key==='ArrowRight'?Math.floor(time/step)*step+step:Math.ceil(time/step)*step-step)
   }
 })
 window.addEventListener('hashchange',route)
 route()
}
init().catch(e=>{$('error').textContent=e.message;$('verdict').textContent='目前無法結算'})
