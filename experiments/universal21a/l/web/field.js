'use strict'
const $=id=>document.getElementById(id)
const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:1})
const names=['Block','Counter','V10'],versions=['V21.A','V18.C','V10']
const colors=['#76e8bd','#ffc36b','#7bbcff']
const tactics=[
 ['截對手的車','#b7efd1','我方看見對手採礦、搬運，就依人流派兵。每個熱區先配一隻攔截兵。'],
 ['先顧自家礦線','#ffe1a0','第三家和我方共用經濟程式。遇到威脅，優先護航、調兵反擊，空檔再截對手的貨。'],
 ['把錢拿去發展','#c8e1ff','原版 V10 按預先算出的路線採礦和運輸。它不派兵，成績取決於能保住多少產能。']
]
let scene,r,rows,ids,points,pending=0
const shot=(t,room=-1)=>'./#'+[r.batch,r.seed,t,room].join('/')
const key=()=>'v21l-review-'+r.seed
const dist=(a,b)=>a[1]===b[1]?Math.max(Math.abs(a[2]-b[2]),Math.abs(a[3]-b[3])):Infinity
const arm=c=>c[4]==='intercept'
const out=c=>r.players[c[0]].room!==c[1]&&['rm','rc','m','c'].includes(c[4])
function stops(){
 const [i,j]=ids
 const t=Math.min(...[r.account.combat[i][j].first,r.account.combat[j][i].first].filter(Boolean))
 let guard=0,max=-1
 scene.frames.forEach((f,n)=>{
   const soldiers=f.creeps.filter(arm),line=f.creeps.filter(out)
   const skirmish=soldiers.some(a=>soldiers.some(b=>a[0]!==b[0]&&dist(a,b)<=4)&&line.some(c=>dist(a,c)<=6))
   const escorted=line.filter(a=>soldiers.some(b=>a[0]===b[0]&&dist(a,b)<=3)).length
   const score=10000*Number(skirmish)+100*escorted+line.length
   if(score>max){max=score;guard=n}
 })
 return {first:scene.frames.findIndex(f=>f.tick>=t),guard,end:scene.frames.length-1}
}
function focus(f,i){
 const home=r.players[i].room
 const outside=f.creeps.filter(c=>c[0]===i&&(out(c)||arm(c))&&c[1]!==home)
 const force=f.creeps.filter(arm)
 const rank=x=>Number(out(x))*18+outside.filter(y=>dist(x,y)<=7).length*3+
   force.reduce((t,y)=>t+(dist(x,y)<=5?(x[0]===y[0]?6:12):0),0)
 const spot=outside.map(c=>[rank(c),c]).sort((a,b)=>b[0]-a[0])[0]?.[1]
 return spot?spot.slice(1,4):[home,...r.players[i].spawn]
}
function paint(el,f,i,point){
 const [room,x,y]=point
 const ctx=el.getContext('2d')
 const ox=Math.max(0,Math.min(18,x-16)),oy=Math.max(0,Math.min(32,y-9))
 ctx.setTransform(22,0,0,22,-ox*22,-oy*22)
 for(let yy=oy;yy<oy+18;yy++)for(let xx=ox;xx<ox+32;xx++){
   const type=scene.terrain[room][yy*50+xx]
   ctx.fillStyle=['#1c3340','#09141e','#414d32'][type];ctx.fillRect(xx,yy,1,1)
   if(type!=='1'){ctx.fillStyle='#ffffff0d';ctx.fillRect(xx,yy,1,.04);ctx.fillRect(xx,yy,.04,1)}
 }
 ctx.translate(.5,.5)
 const circle=(x,y,r,fill,stroke,w=.1)=>{
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2)
   if(fill){ctx.fillStyle=fill;ctx.fill()}
   if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke()}
 }
 const mark=k=>colors[ids.indexOf(k)]||'#a2aaba'
 for(const [j,u,v,type,p] of f.structures)if(j===room){
   if(type==='road'){ctx.fillStyle='#8a979a';ctx.fillRect(u-.42,v-.42,.84,.84)}
   else circle(u,v,.38,'#0d1724',mark(p))
 }
 for(const [u,v] of scene.coords[room]){
   const g=ctx.createRadialGradient(u,v,.3,u,v,3.6)
   g.addColorStop(0,'#ffba36ad');g.addColorStop(1,'#ffba3600');ctx.fillStyle=g;ctx.fillRect(u-4,v-4,8,8)
   ctx.fillStyle='#ffd166';ctx.fillRect(u-.47,v-.47,.94,.94)
 }
 const [u,v]=scene.controllers[room]
 ctx.save();ctx.translate(u,v);ctx.rotate(Math.PI/4);ctx.fillStyle='#c4a3e5';ctx.fillRect(-.48,-.48,.96,.96);ctx.restore()
 const p=r.players.findIndex(q=>q.room===room)
 if(p!==-1)circle(...r.players[p].spawn,.64,'#ffffec',mark(p),.2)
 for(const c of f.creeps){
   const [n,j,a,b,,cargo]=c
   if(j!==room)continue
   if(arm(c))circle(a,b,.73,null,c[7]==='escort'?'#89f6ff':'#ff8574',.135)
   circle(a,b,.445,mark(n),'#031420',.11)
   if(cargo)circle(a,b,.19,'white')
 }
 circle(x,y,1.32,null,'#fffdf0ac',.055)
}
function value(i){
 const s=r.players[i].stats,l=r.ledger[i]
 return s.upgrades+l.liquid+(l.builtValue+l.creepValue+l.spawningValue)/2
}
function select(n){
 if(!scene)return
 const f=scene.frames[n],t=f.tick
 $('time').value=n;$('tick').textContent='T'+fmt(t)
 $('match').href=shot(t)
 history.replaceState(null,'','#'+r.seed+'/'+t)
 for(const b of document.querySelectorAll('[data-stop]')){
   b.disabled=points[b.dataset.stop]<0
   b.setAttribute('aria-pressed',String(n===points[b.dataset.stop]))
 }
 for(const [k,i] of ids.entries()){
   const s=f.scores[i],u=f.account.sides[i],point=focus(f,i),room=point[0]
   const local=f.creeps.filter(c=>c[0]===i&&c[1]===room)
   const amount=s.returned-scene.frames[Math.max(0,n-10)].scores[i].returned
   $('stats'+k).textContent='累計回運 '+fmt(s.returned)+'　軍費 '+fmt(u.raidCost+u.escortCost)
   $('orders'+k).textContent=k===2?'累計外採 '+fmt(s.remoteHarvest)+'，主房採量 '+fmt(s.harvest-s.remoteHarvest):'已造 '+u.raidCount+' 隻攔截兵、'+u.escortCount+' 隻護衛'
   $('cap'+k).textContent=scene.rooms[room]+' · T'+fmt(t)
   $('link'+k).href=shot(t,room)
   $('reading'+k).textContent='本房己方 '+local.length+' 隻，'+(n>=10?'近 500 tick':'開局至今')+'全線回運 '+fmt(amount)
   paint($('shot'+k),f,i,point)
 }
 const [a,b]=ids.map(i=>f.scores[i].returned)
 const sides=ids.slice(0,2).map(i=>f.account.sides[i])
 const costs=sides.map(x=>x.raidCost+x.escortCost)
 const money=costs[0]-costs[1],gap=b-a
 $('prompt').textContent='T'+fmt(t)+'　Block '+(money===0?'與 Counter 軍費相同':(money>0?'多花 ':'少花 ')+fmt(Math.abs(money))+' 軍費')+'，'+(gap===0?'回運相同':(gap>0?'少運回 ':'多運回 ')+fmt(Math.abs(gap)))+'。下一隻兵該放在哪條線？'
}
async function show(seed,when){
 const id=++pending
 scene=null
 $('status').textContent='正在讀取回放…';$('board').hidden=true
 try{
   const entry=rows.find(x=>x.seed===seed)||rows[0],match=await read(entry)
   if(id!==pending)return
   r=entry;scene=match
   ids=versions.map(v=>r.players.findIndex(x=>x.version===v))
   points=stops()
   $('map').value=r.seed
   $('time').max=scene.frames.length-1
   $('number').textContent='第 '+r.batch+' 批　／　地圖 '+r.seed
   const [us,rival,v10]=ids.map(value)
   const podium=ids.map((i,k)=>[names[k],value(i)]).sort((a,b)=>b[1]-a[1])
   $('outcome').textContent=podium.map(([name,v])=>name+' '+fmt(v)).join('　·　')+'。'
   $('difference').textContent='Block 對 V10 '+(us>=v10?'領先 ':'落後 ')+(100*Math.abs(us/v10-1)).toFixed(2)+'%，'+(us===rival?'和 Counter 平手':(us>rival?'贏 Counter ':'輸 Counter ')+fmt(Math.abs(us-rival)))+'。'+(5*us>=6*v10&&us>rival?'兩項都達標。':'未同時達標。')
   $('saved').textContent='此圖筆記只存在本機瀏覽器'
   $('note').value=''
   try{$('note').value=localStorage.getItem(key())||''}catch{$('saved').textContent='此瀏覽器無法儲存筆記'}
   select(when>0&&when<=r.n?scene.frames.findIndex(f=>f.tick>=when):points.guard)
   $('status').textContent='';$('board').hidden=false
 }catch(e){if(id===pending)$('status').textContent='載入失敗。'+e.message}
}
async function init(){
 $('paths').innerHTML=tactics.map(([name,color,rule],k)=>
   '<article class="sheet" style="--mark:'+color+'"><h2><span>'+names[k]+'</span>'+name+'</h2><p class="rule">'+rule+'</p>'+
   '<a class="shot" id="link'+k+'"><canvas id="shot'+k+'" width="704" height="396" aria-label="'+names[k]+' 戰場位置"></canvas><span class="cap" id="cap'+k+'"></span><span class="jump">回放 ↗</span></a>'+
   '<p class="reading" id="stats'+k+'"></p><p id="orders'+k+'"></p><p id="reading'+k+'"></p></article>').join('')
 const response=await fetch('manifest.json')
 if(!response.ok)throw Error('找不到成績')
 rows=(await response.json()).rounds
 $('map').innerHTML=rows.map(x=>'<option value="'+x.seed+'">第 '+x.batch+' 批　'+x.seed+'</option>').join('')
 $('map').disabled=false
 $('map').onchange=()=>show(+$('map').value)
 $('time').oninput=()=>select(+$('time').value)
 $('stops').onclick=e=>{if(scene&&e.target.dataset.stop)select(points[e.target.dataset.stop])}
 $('note').oninput=()=>{
   try{localStorage.setItem(key(),$('note').value);$('saved').textContent='已存在本機瀏覽器 · 地圖 '+r.seed}
   catch{$('saved').textContent='無法儲存，請先複製筆記'}
 }
 const route=()=>show(...location.hash.slice(1).split('/').map(Number))
 window.addEventListener('hashchange',route)
 await route()
}
init().catch(e=>{$('status').textContent=e.message})
