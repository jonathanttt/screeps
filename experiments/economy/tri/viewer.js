'use strict'
const $=id=>document.getElementById(id)
const color=['#58e6d0','#ff856d','#bfabff'],team=[],unowned='#b0c2d2'
const policy={rush:'搶占',avoid:'避戰','avoid-recycle':'避戰·回收',open:'自由'}
const fmt=n=>Number(n||0).toLocaleString('en-US'),T=n=>'T'+fmt(n)
const neutral=[],names=['西北','北','東北','西','中央','東','西南','南','東南']
let run,frames,frame,q=0,span=500,metric='returned',playing=false,time=1,last=0,view='all',selected=4,pin=null
let boards,lens,bases,series
const controller=j=>run.players.findIndex(p=>p.room===j)>=0?run.players.findIndex(p=>p.room===j):frame.rooms[j].holder
const owner=j=>run.players.findIndex(p=>p.room===j)
function nearest(t){
 let lo=0,hi=frames.length-1
 while(lo<hi){
   const mid=(lo+hi)>>1
   if(frames[mid].tick<t)lo=mid+1
   else hi=mid
 }
 return lo>0&&Math.abs(frames[lo-1].tick-t)<Math.abs(frames[lo].tick-t)?lo-1:lo
}
/*V9*/
function baseAt(n){
 return span&&frames[n].tick>span?frames[nearest(frames[n].tick-span)]:null
}
function amount(n,i,key,j){
 const f=frames[n],first=bases[n],s=f.scores[i],start=first?.scores[i]
 if(key==='outside'||key==='alive')return s[key]
 if(key==='central'){key='byRoom';j=4}
 if(key==='byRoom')return s.byRoom[j]-(start?.byRoom[j]||0)
 return s[key]-(start?.[key]||0)
}
function stack(nums){
 const total=nums.reduce((a,b)=>a+b,0)||1
 return nums.map((v,i)=>'<i style="width:'+100*v/total+'%;background:'+color[i]+'"></i>').join('')
}
function setup(){
 team.push(...run.players.map(p=>names[p.room]))
 neutral.push(...run.rooms.map((_,j)=>j).filter(j=>owner(j)<0))
 document.querySelector('.intro h1 span').textContent='SEED '+run.seed
 document.querySelector('.intro p').textContent=run.players.map((p,i)=>team[i]+'採'+policy[p.policy]+'策略').join('、')+'。三方可偵察六間中立房並依現況改派。'
 const headers=$('contest').closest('table').querySelectorAll('thead th')
 team.forEach((name,i)=>{headers[i+1].textContent=name+'採量'})
 boards=run.rooms.map((name,j)=>{
   const b=document.createElement('button')
   b.className='room';b.title=names[j]+' '+name+'　點擊放大'
   b.innerHTML='<canvas></canvas><strong></strong><em></em><span class="volume"></span><span class="bar"></span>'
   b.onclick=()=>focus(j)
   $('rooms').append(b)
   const mini=document.createElement('button')
   mini.textContent=name;mini.onclick=()=>focus(j);$('minis').append(mini)
   return {j,box:b,owner:owner(j),canvas:b.children[0],mini}
 })
 $('scores').innerHTML=run.players.map((p,i)=>'<article class="score" style="--c:'+color[i]+'"><div class="team"><strong>'+team[i]+'</strong><span>'+policy[p.policy]+'</span><b></b></div><div class="progress"><i></i></div><div class="stats"></div><div class="targets"></div></article>').join('')
}
function focus(j){
 selected=j;view='single';pin=null
 $('rooms').hidden=true;$('detail').hidden=false
 lens={j,owner:owner(j),canvas:$('zoom')}
 $('focus').setAttribute('aria-pressed','true');$('all').setAttribute('aria-pressed','false')
 drawMaps()
}
function overview(){
 view='all';pin=null;$('rooms').hidden=false;$('detail').hidden=true
 $('focus').setAttribute('aria-pressed','false');$('all').setAttribute('aria-pressed','true')
 drawMaps()
}
function drawMaps(){
 for(const b of boards){
   const j=b.j,h=controller(j),tint=color[h]||unowned
   const values=team.map((_,i)=>amount(q,i,'byRoom',j)),total=values.reduce((a,b)=>a+b,0)
   const shared=frame.contest[j].ticks-(bases[q]?.contest[j].ticks||0)
   const triple=frame.contest[j].triple-(bases[q]?.contest[j].triple||0)
   b.mini.style.color=tint;b.mini.setAttribute('aria-pressed',String(selected===j))
   if(view!=='all')continue
   drawBoard(b)
   const [,name,tag,volume,bar]=b.box.children
   b.box.style.borderColor=h>=0?tint:'#35495b'
   name.style.color=tint
   name.textContent=run.rooms[j]+(b.owner>=0?' '+team[h]:h>=0?' '+team[h]+'約':'')
   tag.hidden=!shared;tag.textContent=triple?'三方共採':shared?'共採':''
   volume.textContent=b.owner>=0?'RCL '+frame.scores[b.owner].rcl:total?'+'+fmt(total):''
   volume.hidden=!volume.textContent
   bar.innerHTML=stack(values)
   b.box.title=names[j]+' '+run.rooms[j]+'　'+team.map((v,i)=>v+' '+fmt(values[i])).join('　')+'　共採 '+shared+' tick，三方同採 '+triple+' tick'
 }
 if(view==='single'){
   drawBoard(lens)
   const r=frame.rooms[selected],h=controller(selected)
   $('caption').textContent=run.rooms[selected]+' · '+(owner(selected)>=0?team[h]+'主房':h>=0?team[h]+'預約餘 '+r.reservation+' tick':'中立')+' · 礦量 '+r.sources.map(fmt).join(' / ')+' · '+r.dots.length+' 人'
 }else $('caption').textContent='點房間放大　色條為區間外採占比'
}
function cards(){
 for(let i=0;i<3;i++){
   const s=frame.scores[i],a=$('scores').children[i],r=s.rcl
   a.querySelector('.team b').textContent='RCL '+r
   a.querySelector('.progress i').style.width=Math.min(100,s.progress*100/[0,200,45000,135000,405000,1215000,3645000,10935000][r]||0)+'%'
   a.querySelector('.stats').innerHTML=[['外採',amount(q,i,'remoteHarvest')],['回運',amount(q,i,'returned')],['升級點',amount(q,i,'upgrades')],['外派',s.outside]].map(([k,v],j)=>'<span>'+k+'</span><b class="'+(j===1?'em':'')+'">'+fmt(v)+'</b>').join('')
   a.querySelector('.targets').textContent='派往　'+(s.targets.map(k=>names[k]).join('、')||'尚未外派')
 }
 const co=neutral.filter(j=>frame.contest[j].ticks>(bases[q]?.contest[j].ticks||0))
 const all3=co.filter(j=>frame.contest[j].triple>(bases[q]?.contest[j].triple||0))
 $('contested').textContent=all3.length?'三方同採 '+all3.map(j=>names[j]).join('、'):co.length?'共採 '+co.map(j=>names[j]).join('、'):'區間內無共採'
}
const gaps=(a,b)=>(run.gaps||[]).filter(g=>b>=g.from&&a<g.to)
let charts={}
const pad=51,right=10
function layer(id){
 const c=$(id),w=Math.max(1,c.clientWidth),h=Math.max(1,c.clientHeight),canvas=document.createElement('canvas'),g=fit(canvas,w,h)
 const x=t=>pad+(w-pad-right)*t/run.end
 g.textBaseline='middle';g.textAlign='right';g.font='11px Consolas,monospace'
 g.fillStyle='#0a1621';g.fillRect(pad,4,w-pad-right,h-25)
 for(let k=0;k<=5;k++){
   const t=Math.round(k/5*run.end),a=x(t)
   g.fillStyle='#233649';g.fillRect(a,4,1,h-25)
   g.fillStyle='#a2b9cc';g.textAlign=k===5?'right':'center'
   g.fillText(t>=1000?+(t/1000).toFixed(1)+'k':String(t),a,h-9)
 }
 g.textAlign='right'
 return charts[id]={canvas,w,h,g,x}
}
function renderChart(){
 bases=frames.map((_,n)=>baseAt(n))
 series=team.map((_,i)=>frames.map((f,n)=>amount(n,i,metric)))
 $('unit').textContent=['outside','alive'].includes(metric)?'當下人數':span?'近 '+fmt(span)+' tick':'開局至今'
 const {g,w,h,x}=layer('trend'),high=Math.max(1,...series.flat()),max=Math.ceil(high*1.06)
 const y=n=>h-22-n*(h-30)/max
 for(let k=0;k<=3;k++){
   const v=Math.round(max*k/3)
   g.fillStyle='#263949';g.fillRect(pad,y(v),w-pad-right,1)
   g.fillStyle='#a7bed2';g.fillText(v>=10000?+(v/1000).toFixed(1)+'k':fmt(v),pad-8,y(v))
 }
 for(const [i,values] of series.entries()){
   g.strokeStyle=color[i];g.lineWidth=1.7;g.lineJoin='round'
   g.beginPath();values.forEach((v,n)=>g.lineTo(x(frames[n].tick),y(v)));g.stroke()
 }
 charts.trend.y=y
}
function renderHeat(){
 const {g,w,h,x}=layer('heat'),row=(h-25)/6
 for(const [l,j] of neutral.entries()){
   const y=4+l*row
   g.fillStyle=j===4?'#f8df8c':'#b7cad9'
   g.fillText(run.rooms[j],pad-8,y+row/2)
   g.fillStyle='#253849';g.fillRect(pad,y,w-pad-right,row-4)
   for(let n=1;n<frames.length;n++){
     const f=frames[n],prev=frames[n-1]
     const values=f.scores.map((s,i)=>s.byRoom[j]-prev.scores[i].byRoom[j])
     const total=values.reduce((a,b)=>a+b,0),a=x(prev.tick),d=x(f.tick)-a+.3
     let p=y
     if(total)for(let i=0;i<3;i++)if(values[i]){
       const height=(row-6)*values[i]/total
       g.fillStyle=color[i];g.fillRect(a,p,d,height);p+=height
     }
     if(f.rooms[j].holder>=0){g.fillStyle=color[f.rooms[j].holder];g.fillRect(a,y+row-5,d,2)}
   }
 }
}
function cursor(){
 $('values').innerHTML=team.map((v,i)=>'<span style="color:'+color[i]+'">'+v+' <b>'+fmt(series[i][q])+'</b></span>').join('')

 for(const key of ['heat','trend']){
   const {canvas,w,h,x,y}=charts[key],g=fit($(key),w,h),a=x(frame.tick)
   if(!w||!h||!canvas.width||!canvas.height)continue
   g.clearRect(0,0,w,h);g.drawImage(canvas,0,0,w,h)
   g.fillStyle='#07101e44';g.fillRect(a,4,Math.max(0,w-right-a),h-25)
   for(const gap of (run.gaps||[])){
     const l=x(gap.from),r=x(gap.to)
     g.fillStyle='#efbd63';g.fillRect(l-1,4,Math.max(2,r-l),h-25)
   }
   g.fillStyle='#ffffffd9';g.fillRect(a-1,3,1.7,h-22)
   if(y)series.forEach((v,i)=>circle(g,a,y(v[q]),3,color[i],'#102330',1))
 }
}

function jump(n,label=T(n)){
 return n&&n<=run.end?'<button data-t="'+n+'">'+label+'</button>':'—'
}
function events(){
 const items=[]
 for(const j of neutral){
   const t=run.contest[j].first
   if(t)items.push([t,names[j]+'共採'])
   const first=frames.find(f=>f.contest[j].triple>0)
   if(first)items.push([first.tick,names[j]+'三方同採區間'])
 }
 run.players.forEach((p,i)=>{
   for(const [key,label] of [['reserved','預約'],['rcl5',' RCL 5']]){
     const t=p.milestones[key]
     if(t)items.push([t,team[i]+label])
   }
 })
 const first=run.players.map(p=>p.milestones.firstReturn).filter(Boolean).sort((a,b)=>a-b)[0]
 if(first)items.push([first,'首筆回運'])
 $('events').innerHTML='<small>跳到事件</small>'+jump(1,'開局')+
 items.sort((a,b)=>a[0]-b[0]).map(([t,label])=>jump(t,label+'<b>'+T(t)+'</b>')).join('')+
 jump(run.end,run.verified?'終局':'最新')
}
function tables(){
 $('until').textContent=T(frame.tick)
 $('results').innerHTML=frame.scores.map((s,i)=>{
   const m=run.players[i].milestones
   return '<tr><td style="color:'+color[i]+'">'+team[i]+'</td><td>'+s.seen+' / 6</td>'+
   ['firstHarvest','firstReturn','reserved','rcl5'].map(k=>'<td>'+(m[k]<=frame.tick?jump(m[k]):'—')+'</td>').join('')+
   [s.remoteHarvest,s.returned,s.upgrades].map(v=>'<td>'+fmt(v)+'</td>').join('')+'</tr>'
 }).join('')
 $('contest').innerHTML=neutral.map(j=>{
   const c=frame.contest[j]
   return '<tr><td><button data-j="'+j+'">'+names[j]+' '+run.rooms[j]+'</button></td>'+
   [...frame.scores.map(s=>s.byRoom[j]),c.ticks,c.same,c.triple].map(v=>'<td>'+fmt(v)+'</td>').join('')+
   '<td>'+(team[frame.rooms[j].holder]||'—')+'</td></tr>'
 }).join('')
}
function show(n){
 q=Math.max(0,Math.min(n,frames.length-1));frame=frames[q]
 $('tick').textContent=T(frame.tick);$('seek').value=frame.tick
 $('previous').disabled=!q;$('next').disabled=frame.tick===run.end
 drawMaps();cards();cursor();tables()
}
function pause(){
 playing=false;$('play').textContent=frame.tick===run.end?'↻ 重播':'▶ 播放'
}
function seek(t){
 show(nearest(t));time=frame.tick;pause()
}
function advance(now){
 if(!playing)return
 time=Math.min(run.end,time+Math.min(150,now-last)*Number($('speed').value)/1000);last=now
 const n=nearest(time)
 if(n!==q)show(n)
 if(time>=run.end)pause()
 else requestAnimationFrame(advance)
}
function play(){
 if(playing){pause();return}
 if(q===frames.length-1)seek(1)
 playing=true;last=performance.now();time=frame.tick
 $('play').textContent='Ⅱ 暫停';requestAnimationFrame(advance)
}
function csv(){
 const rows=[['tick','player','policy','rcl','progress','upgrades','harvest','remote','returned','spawn_cost','alive','outside','scouted','targets','missing_event_ticks_cumulative',...neutral.map(j=>'harvest_'+run.rooms[j]),...neutral.map(j=>'holder_'+run.rooms[j])]]
 for(const f of frames)f.scores.forEach((s,i)=>rows.push([f.tick,run.players[i].name,run.players[i].policy,s.rcl,s.progress,s.upgrades,s.harvested,s.remoteHarvest,s.returned,s.spent,s.alive,s.outside,s.seen,s.targets.map(j=>run.rooms[j]).join('|'),gaps(0,f.tick).reduce((n,g)=>n+g.to-g.from+1,0),...neutral.map(j=>s.byRoom[j]),...neutral.map(j=>run.players[f.rooms[j].holder]?.name||'')]))
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([rows.map(r=>r.join(',')).join('\r\n')],{type:'text/csv'}))
 a.download='triad-'+run.seed+'-'+run.end+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function bind(){
 $('play').onclick=play;$('seek').oninput=e=>seek(+e.target.value)
 $('all').onclick=overview;$('focus').onclick=()=>focus(selected)
 $('next').onclick=()=>seek(frames[Math.min(q+1,frames.length-1)].tick)
 $('previous').onclick=()=>seek(frames[Math.max(0,q-1)].tick)
 $('end').onclick=()=>seek(run.end)
 $('metric').onchange=e=>{metric=e.target.value;renderChart();cursor()}
 $('window').onchange=e=>{span=+e.target.value;renderChart();show(q)}
 $('trails').onchange=$('labels').onchange=drawMaps
 $('zoom').onclick=overview;$('download').onclick=csv
 document.addEventListener('click',e=>{
   const el=e.target.closest('button')
   if(el?.dataset.t)seek(+el.dataset.t)
   if(el?.dataset.j){focus(+el.dataset.j);$('arena').scrollIntoView()}
 })
 for(const id of ['trend','heat']){
   const c=$(id)
   function move(e){const {left,width}=c.getBoundingClientRect()
     const t=Math.max(1,Math.min(run.end,Math.round((e.clientX-left-pad)/(width-pad-right)*run.end)))
     seek(t)
   }
   c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);move(e)}
   c.onpointermove=e=>{if(c.hasPointerCapture(e.pointerId))move(e)}
 }
 document.addEventListener('keydown',e=>{
   if(e.code==='Escape')overview()
   if(e.target.closest('input,select,button'))return
   if(e.code==='Space'){e.preventDefault();play()}
   if(e.code==='ArrowRight')$('next').click()
   if(e.code==='ArrowLeft')$('previous').click()
 })
 const watch=new ResizeObserver(()=>{if($('trend').clientWidth&&$('heat').clientWidth){renderChart();renderHeat();show(q)}})
 watch.observe($('trend'));watch.observe($('heat'));watch.observe($('rooms'))
}
async function init(){
 const bytes=Uint8Array.from(atob($('record').textContent.trim()),c=>c.charCodeAt(0))
 run=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
 frames=run.frames
 $('status').innerHTML='<b>'+(run.verified?(run.gaps?.length?'續跑完賽':'已驗證'):'階段回放')+'</b>　'+T(run.end)+'　/　'+fmt(frames.length)+' 幀'
 $('end').textContent=T(run.end);$('seek').max=run.end
 $('foot').textContent='Screeps '+run.engine+'　·　@​screeps/engine '+run.processor+'　·　每 50 tick 抽樣　·　單場觀察，尚未輪換出生位置'
 if(run.gaps?.length){
   const when=run.gaps.map(g=>T(g.from)+'–'+T(g.to)).join('、')
   $('gap').hidden=false
   $('gap').innerHTML='黃線標出 '+when+' 的統計缺口。個別採量、回運、生成支出與共採等事件不含這段，RCL 與升級點完整。 <a href="#audit">查看紀錄</a>'
   $('audit').textContent='存檔續跑。'+when+' 全圖合計採到 '+fmt(run.gaps.reduce((z,g)=>z+g.energy,0))+' 能量，無完整逐人明細，未估算或分攤。其餘統計由引擎事件累計，預約與人數由快照讀取。'
 }
 $('app').hidden=false
 setup();bind();events();renderChart();renderHeat()
 const t=+new URLSearchParams(location.hash.slice(1)).get('t')
 seek(t>0?t:Math.min(1500,Math.round(run.end/2)))
}
init().catch(e=>{$('status').textContent='無法開啟資料，請使用新版 Edge 或 Chrome。'+e.message;console.error(e)})
