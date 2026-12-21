'use strict'
const $=s=>document.getElementById(s)
const ink=['#ffae74','#67e4c7','#c4a1ff'],gold='#f4d881'
const role={m:'礦',u:'升',c:'車',rv:'約',rc:'運',d:'補',scout:'探',raider:'攻',medic:'+'}
const jobs={m:'礦工',u:'升級工',c:'貨車',rv:'預約工',rc:'外礦車',d:'補給員',scout:'偵察兵'}
const T=t=>t==null?'—':'T'+t
const num=n=>n.toLocaleString('en-US')
let data,rows,panes=[],tick=5,playing=false,then=0,group='all'
const colors={raider:'#ff865f',medic:'#d6abff',c:'#70caff',rc:'#70caff',rv:'#ffe098',u:'#7ae5bd',m:'#4cdecf',d:'#88daed',scout:'#aaa'}
const viewport=()=>({front:[6,0,31],gate:[15,0,18],full:[0,0,50]}[$('view').value])
function frameStats(s){
 let n=0
 for(const f of s){n+=f.d.length;f.loss=n}
 return s
}
function setPanes(){
 panes=[rows.real,rows[$('left').value],rows[$('right').value]]
 $('panes').innerHTML=panes.map(({result:r},i)=>
   '<article style="--ink:'+ink[i]+'"><div class="bar"><h3 style="color:var(--ink)">'+r.name+'</h3><span>'+(i?'推演 '+(i===1?'A':'B'):'原始歷史')+'</span></div>'+
   '<canvas id="map'+i+'" width="840" height="840" aria-label="'+r.name+' 房間地圖"></canvas><div class="stats" id="stats'+i+'"></div><div class="event" id="event'+i+'"></div></article>').join('')
 $('legend').innerHTML=panes.map(({result:r},i)=>'<span style="color:'+ink[i]+'">━ '+r.name+'</span>').join('')
 document.querySelectorAll('#rows tr').forEach(tr=>tr.classList.toggle('selected',tr.dataset.id===$('right').value))
 paint()
}
function drawMap(row,i){
 const {state:s,result:r}=row,f=s[tick],c=$('map'+i),g=c.getContext('2d')
 const [ox,oy,w]=viewport(),z=c.width/w,X=x=>(x-ox+.5)*z,Y=y=>(y-oy+.5)*z
 const box=(x,y,d,color)=>{g.fillStyle=color;g.fillRect(X(x)-z*d/2,Y(y)-z*d/2,z*d,z*d)}
 const circ=(x,y,d,color)=>{g.fillStyle=color;g.beginPath();g.arc(X(x),Y(y),d*z,0,Math.PI*2);g.fill()}
 const mark=(x,y,text,color,size=.8)=>{g.fillStyle=color;g.font='bold '+(z*size)+'px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText(text,X(x),Y(y))}
 const line=(x,y,a,b,color,width)=>{g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(X(x),Y(y));g.lineTo(X(a),Y(b));g.stroke()}
 const back=f.safe?'#0b312e':'#0e1f2c'
 g.fillStyle=back;g.fillRect(0,0,c.width,c.height)
 for(let y=oy;y<oy+w;y++)for(let x=ox;x<ox+w;x++){
   const n=Number(data.terrain[y*50+x]);box(x,y,.97,n&1?'#26394a':n&2?'#1a393a':back)
   if(x%5===0&&y%5===0)box(x,y,.09,'#48616a')
 }
 for(const [type,x,y]of data.structures){
   if(type==='controller'){circ(x,y,.85,'#728697');mark(x,y,'◆','#eef7ff',1.1)}
   else if(type==='spawn'){circ(x,y,.82,'#eef7ff');circ(x,y,.59,'#234755');mark(x,y,'S',gold,.82)}
   else if(type==='extension'){circ(x,y,.43,'#859197');circ(x,y,.24,gold)}
   else if(type==='source')box(x,y,.89,gold)
   else if(type==='road')box(x,y,.65,'#474943')
   else if(type==='constructedWall')box(x,y,.9,'#405568')
 }
 for(const [x,y]of r.positions){
   g.setLineDash([z*.4,z*.33]);g.lineWidth=2.5;g.strokeStyle='#ffe89470'
   g.strokeRect(X(x)-5.5*z,Y(y)-5.5*z,z*11,z*11);g.setLineDash([])
   box(x,y,1.13,gold);box(x,y,.81,'#6e532a');mark(x,y,'塔',gold,.72)
 }
 for(let j=Math.max(1,tick-10);j<=tick;j++){
   const before=s[j-1].u
   for(const [id,x,y]of s[j].u){
    const p=before.find(a=>a[0]===id)
    if(!p||p[1]===x&&p[2]===y)continue
    const k=data.roles[id][0],bad=k==='raider'||k==='medic'
    line(p[1],p[2],x,y,colors[k]+(bad?'9a':'4d'),bad?z*.23:z*.1)
   }
 }
 for(let j=Math.max(1,tick-28);j<=tick;j++)for(const id of s[j].d){
   const last=s[j-1].u.find(o=>o[0]===id)
   if(last)mark(last[1],last[2],'×','#ff8066',1.6)
 }
 for(const [x,y,a,b,k]of f.a)line(x,y,a,b,k==='h'?'#ae9aff':k==='t'?gold:'#ff7055',k==='t'?5:3)
 for(const [id,x,y,hp]of f.u){
   const [k,max]=data.roles[id],enemy=k==='raider'||k==='medic',d=enemy?.61:.46
   if(enemy){circ(x,y,.88,'#ffae7430');if(k==='raider'){g.save();g.translate(X(x),Y(y));g.rotate(Math.PI/4);g.fillStyle=colors[k];g.fillRect(-z*.53,-z*.53,z*1.06,z*1.06);g.restore()}else circ(x,y,d,colors[k])}
   else circ(x,y,d,colors[k])
   if(w<=31||enemy)mark(x,y,role[k]||'', '#09151b',enemy?.8:.65)
   if(hp<max||enemy){g.fillStyle='#4a2535';g.fillRect(X(x)-z*.55,Y(y)-z*.78,z*1.1,z*.15);g.fillStyle=enemy?'#ff947a':'#73edce';g.fillRect(X(x)-z*.55,Y(y)-z*.78,z*1.1*hp/max,z*.15)}
 }
 const attacker=f.u.find(u=>data.roles[u[0]][0]==='raider')
 const active=f.safe?'保護中':r.activated===tick?'申請保護':attacker?'交戰中':'威脅解除'
 if(f.safe){g.strokeStyle=ink[1];g.lineWidth=9;g.strokeRect(0,0,c.width,c.height)}
 $('stats'+i).innerHTML='<span>陣亡 <b>'+f.loss+'</b></span><span>'+active+'</span><span>攻擊兵 '+(attacker?num(attacker[3])+' HP':'已倒下')+'</span><span>'+(i?'塔能 '+(f.e.length?f.e.join(' / '):'—'):'升級 +'+num(f.progress))+'</span>'
 const last=s.slice(0,tick+1).findLastIndex(v=>v.d.length)
 $('event'+i).textContent=r.neutral!=null&&tick>=r.neutral?T(r.neutral)+' 擊倒攻擊兵':r.activated!=null&&tick>=r.activated?T(r.activated)+' 申請，'+T(r.activated+1)+' 生效':last>=0?T(last)+' 損失'+s[last].d.map(id=>jobs[data.roles[id][0]]).join('、'):i&&r.positions.length?'每塔起始 '+r.energy+'e，T'+r.delay+' 開火':i?'尚未觸發保護':'北口入侵 · 實戰紀錄'
}
function drawCurve(){
 const c=$('loss'),g=c.getContext('2d'),w=c.clientWidth,h=c.clientHeight
 c.width=w*2;c.height=h*2;g.scale(2,2)
 const x=t=>24+(w-36)*t/data.ticks,y=v=>h-20-v*(h-32)/18
 g.font='11px monospace'
 for(const v of [0,4,8,12,16]){
   g.fillStyle='#97afc3';g.fillText(v,1,y(v)+3);g.fillStyle='#283e4b';g.fillRect(24,y(v),w-36,1)
 }
 for(const a of [0,50,100,150,200])g.fillText('T'+a,x(a),h-4)
 panes.forEach((p,i)=>{
   g.beginPath();g.lineWidth=2;g.setLineDash(i===2?[4,3]:[]);g.strokeStyle=ink[i]
   p.state.forEach((f,j)=>{if(j)g.lineTo(x(j),y(p.state[j-1].loss));g.lineTo(x(j),y(f.loss))});g.stroke()
   g.fillStyle=ink[i];g.beginPath();g.arc(x(tick),y(p.state[tick].loss),3,0,Math.PI*2);g.fill()
 })
 g.fillStyle='#95b9d9';g.fillRect(x(tick),4,1,h-18)
}
function paint(){
 $('time').textContent=T(tick);$('tick').value=tick
 panes.forEach(drawMap);drawCurve()
 $('insight').textContent=panes.slice(1).map(({result:r},i)=>(i?'B':'A')+' 結算　陣亡 '+r.lost+'，射擊 '+r.spent+'e，'+(r.activated==null?'未使用安全模式':T(r.activated)+' 開啟安全模式')).join('　／　')
}
function pause(){playing=false;$('play').textContent='播放'}
function jump(t){pause();tick=Math.min(data.ticks,Math.max(0,t));paint()}
function play(now){
 if(!playing)return
 const n=Math.floor((now-then)*Number($('speed').value)/1000)
 if(n){then+=n*1000/Number($('speed').value);tick=Math.min(data.ticks,tick+n);paint()}
 if(tick===data.ticks)pause()
 else requestAnimationFrame(play)
}
function results(){
 const include=r=>group==='all'||r.id==='pair'||r.id==='none'||(group==='delay'?r.delay>0:group==='bank'?r.id.startsWith('bank')||r.id==='empty':group==='safe'?r.protection!=='off':['single','core','healer'].includes(r.id))
 $('rows').innerHTML=data.rows.map(v=>v.result).filter(include).map(r=>'<tr data-id="'+r.id+'" class="'+(r.id===$('right').value?'selected':'')+'"><td><button data-case="'+r.id+'">'+r.name+'</button></td>'+
 [r.energy||'—',T(r.firstHit),T(r.activated),T(r.neutral),num(r.damage),'<b class="'+(r.lost?'east':'west')+'">'+r.lost+'</b>',r.spent].map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')
}
async function boot(){
 const res=await fetch('raid.bin');if(!res.ok)throw Error('HTTP '+res.status)
 data=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).json()
 rows={real:{state:frameStats(data.real),result:{name:'實戰 · 無塔',positions:[]}}}
 for(const row of data.rows){frameStats(row.state);rows[row.result.id]=row}
 const [a,b,t,v]=location.hash.slice(1).split('/')
 for(const id of ['left','right']){
   const sel=$(id)
   for(const {result:r}of data.rows)sel.add(new Option(r.name,r.id))
   sel.value=id==='left'?(rows[a]?.result?.id||'single'):(rows[b]?.result?.id||'hybrid')
   sel.onchange=()=>{pause();setPanes()}
 }
 if(['front','gate','full'].includes(v))$('view').value=v
 if(/^\d+$/.test(t))tick=Math.min(data.ticks,+t)
 $('view').onchange=paint
 $('status').hidden=true;$('play').disabled=false
 $('tick').oninput=e=>jump(+e.target.value)
 $('prev').onclick=()=>jump(tick-1);$('next').onclick=()=>jump(tick+1)
 for(const btn of document.querySelectorAll('[data-t]'))btn.onclick=()=>jump(+btn.dataset.t)
 for(const btn of document.querySelectorAll('[data-kind]'))btn.onclick=()=>{
   group=btn.dataset.kind;for(const b of document.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',b===btn);results()
 }
 $('rows').onclick=e=>{if(e.target.dataset.case){$('right').value=e.target.dataset.case;pause();setPanes();$('arena').scrollIntoView()}}
 $('loss').onclick=e=>jump(Math.round((e.offsetX-24)*data.ticks/($('loss').clientWidth-36)))
 $('play').onclick=()=>{if(playing)return pause();if(tick>=data.ticks)jump(0);then=performance.now();playing=true;$('play').textContent='暫停';requestAnimationFrame(play)}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 window.addEventListener('resize',drawCurve)
 results();setPanes()
}
boot().catch(e=>{$('status').hidden=false;$('status').textContent='回放載入失敗。請更新瀏覽器或重新整理。 '+e.message})

