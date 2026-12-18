'use strict'
// Identity follows the account through a change of spawn or strategy. Older
// saves identify accounts by their original usernames. Do not infer from rooms.
function identities(players){
 const legacy={West:'P01',East:'P02',North:'P03'}
 const palette={P01:['青綠','#58e6d0'],P02:['橘紅','#ff856d'],P03:['紫色','#bfabff'],
   P04:['金黃','#f6cc59'],P05:['天藍','#60b5ff'],P06:['粉紅','#ff94c9'],
   P07:['草綠','#a6dd64'],P08:['銀白','#d7e3f2']}
 const used=new Set()
 return players.map(p=>{
   const id=p.playerId||legacy[p.name]||p.name
   if(!Object.hasOwn(palette,id)||used.has(id))throw Error('玩家 ID 未註冊或重複 '+id)
   used.add(id)
   const [name,color]=palette[id]
   return {id,name,color}
 })
}
if(typeof module!=='undefined'&&module.exports)module.exports=identities
else {
const $=id=>document.getElementById(id)
let roster,color,team,neutral,names
const unowned='#b0c2d2'
const policy={conquer:'征服型',economy:'經濟型',avoid:'避戰型'}
const fmt=n=>Number(n||0).toLocaleString('en-US'),T=n=>'T'+fmt(n)

let run,frames,frame,q=0,span=2000,metric='upgrades',playing=false,time=1,last=0,view='all',selected=4,pin=null
let boards,lens,bases,series
const controller=j=>frame.rooms[j].city>=0?frame.rooms[j].city:frame.rooms[j].holder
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
 if(['outside','alive','cities','fields'].includes(key))return s[key]
 if(key==='central'){key='byRoom';j=4}
 if(key==='byRoom')return s.byRoom[j]-(start?.byRoom[j]||0)
 return s[key]-(start?.[key]||0)
}
function stack(nums){
 const total=nums.reduce((a,b)=>a+b,0)||1
 return nums.map((v,i)=>'<i style="width:'+100*v/total+'%;background:'+color[i]+'"></i>').join('')
}
function setup(){
 $('roster').innerHTML=roster.map((p,i)=>'<span title="'+p.id+'" style="color:'+p.color+'">● '+p.name+' · '+policy[run.players[i].policy]+'</span>').join('　')
 $('rosterHeaders').innerHTML='<th>房間</th>'+roster.map(p=>'<th style="color:'+p.color+'">'+p.name+'採量</th>').join('')+'<th>同房共採</th><th>同礦共採</th><th>三方同採</th><th>預約或領有</th>'
 document.querySelectorAll('[data-policy]').forEach(el=>{
  const i=run.players.findIndex(p=>p.policy===el.dataset.policy)
  if(i>=0){el.textContent=team[i];el.style.color=color[i]}
 })
 boards=run.rooms.map((name,j)=>{
   const b=document.createElement('button')
   b.className='room';b.title=name+'　點擊放大'
   b.innerHTML='<canvas></canvas><strong></strong><em></em><span class="volume"></span><span class="bar"></span>'
   b.onclick=()=>focus(j)
   $('rooms').append(b)
   const mini=document.createElement('button')
   mini.textContent=name;mini.onclick=()=>focus(j);$('minis').append(mini)
   return {j,box:b,owner:owner(j),canvas:b.children[0],mini}
 })
 $('scores').innerHTML=run.players.map((p,i)=>'<article class="score" data-id="'+roster[i].id+'" style="--c:'+color[i]+'"><div class="team"><strong>'+team[i]+'</strong><span>'+policy[p.policy]+'</span><b></b></div><div class="progress"><i></i></div><div class="stats"></div><div class="targets"></div></article>').join('')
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
   name.textContent=run.rooms[j]+(frame.rooms[j].city>=0?' '+team[h]:h>=0?' '+team[h]+'約':'')
   const r=frame.rooms[j],site=r.structures.find(x=>x[2]==='spawnSite')
   const prev=frames[q-1]?.scores.reduce((sum,s)=>sum+s.skirmish[j],0)||0
   const hit=frame.scores.reduce((sum,s)=>sum+s.skirmish[j],0)-prev
   tag.hidden=!(shared||hit);tag.classList.toggle('hit',hit>0)
   tag.textContent=hit?'⚔ '+fmt(hit):triple?'三方共採':shared?'共採':''
   tag.title=hit?'前一幀至本幀的對敵傷害':'統計區間內曾同時採礦'
   volume.textContent=r.city>=0?'RCL '+r.rcl+(site?' · 建 '+site[4]+'%':r.structures.some(x=>x[2]==='city')?' · 分城':''):total?'+'+fmt(total):''
   volume.hidden=!volume.textContent
   bar.innerHTML=stack(values)
   b.box.title=run.rooms[j]+'　'+team.map((v,i)=>v+' '+fmt(values[i])).join('　')+'　共採 '+shared+' tick，三方同採 '+triple+' tick'
 }
 if(view==='single'){
   drawBoard(lens)
   const r=frame.rooms[selected],h=controller(selected)
   $('caption').textContent=run.rooms[selected]+' · '+(r.city>=0?team[h]+(owner(selected)>=0?'主房':'分城')+' RCL '+r.rcl:h>=0?team[h]+'預約餘 '+r.reservation+' tick':'中立')+' · 礦量 '+r.sources.map(fmt).join(' / ')+' · '+r.dots.length+' 人'
 }else $('caption').textContent='點房間放大　色條為區間外採占比'
}
function cards(){
 for(let i=0;i<team.length;i++){
   const s=frame.scores[i],a=$('scores').children[i],r=s.rcl
   a.querySelector('.team b').textContent='GCL '+s.gcl+' · RCL '+r
   a.querySelector('.progress i').style.width=Math.min(100,s.progress*100/[0,200,45000,135000,405000,1215000,3645000,10935000][r]||0)+'%'
   a.querySelector('.stats').innerHTML=[['總採',amount(q,i,'harvested')],['升級點',amount(q,i,'upgrades')],['人口',s.alive],['領地',s.cities],['受傷',amount(q,i,'wounds')]].map(([k,v],j)=>'<span>'+k+'</span><b class="'+(j===1?'em':'')+'">'+fmt(v)+'</b>').join('')
   a.querySelector('.targets').textContent='外礦 '+s.fields+' 點　'+(s.targets.map(k=>names[k]).join('、')||'尚未外派')
 }
 const attacker=run.players.findIndex(p=>p.policy==='conquer'),w=frame.scores[attacker]
 const fronts=neutral.filter(j=>frame.rooms[j].city>=0).map(j=>{
  const room=frame.rooms[j],site=room.structures.find(s=>s[2]==='spawnSite')
  return '<button data-j="'+j+'" style="color:'+color[room.city]+'">'+team[room.city]+' '+run.rooms[j]+' RCL '+room.rcl+(site?' · 建造 '+site[4]+'%':room.structures.some(s=>s[2]==='city')?' · 已建城':' · 已佔領')+'</button>'
 })
 $('lineup').innerHTML='<small>'+team[attacker]+'戰兵 '+w.guards+'　區間傷害 '+fmt(amount(q,attacker,'damage'))+'</small>'+(w.raid?'<button data-j="'+w.raid+'">目標 '+run.rooms[w.raid]+' ↗</button>':'')+fronts.join('')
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
 $('unit').textContent=['outside','alive','fields','cities'].includes(metric)?'當下數量':span?'近 '+fmt(span)+' tick':'開局至今'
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
 const {g,w,h,x}=layer('heat'),row=(h-25)/neutral.length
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
     if(total)for(let i=0;i<team.length;i++)if(values[i]){
       const height=(row-6)*values[i]/total
       g.fillStyle=color[i];g.fillRect(a,p,d,height);p+=height
     }
     if(f.rooms[j].city>=0){g.fillStyle=color[f.rooms[j].city];g.fillRect(a,y+row-6,d,4)}
     else if(f.rooms[j].holder>=0){g.fillStyle=color[f.rooms[j].holder];g.fillRect(a,y+row-5,d,1.5)}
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
   if(t&&j===4)items.push([t,names[j]+'共採'])
   const first=frames.find(f=>f.contest[j].triple>0)
   if(first&&j===4)items.push([first.tick,names[j]+'三方同採區間'])
 }
 run.players.forEach((p,i)=>{
   for(const [key,label] of [['firstStrike','首次交戰'],['reserved','首次預約'],['breach','攻擊預約'],['rcl5',' RCL 5'],['gcl2',' GCL 2'],['second','佔領分城'],['online','分城完工'],['localBirth','分城首產'],['rcl6',' RCL 6']]){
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
// Seed 11989, old three-player competition. Column upgrades_total of
// experiments/economy/tri/intervals.csv, every 500 ticks, keyed by stable ID.
const priorPoints={"P01":[0,16,1604,11374,17721,20724,32027,42621,47635,55000,62184,74444,84192,95397,106278,114050,123090,130481,140792,147977,159953,170454,176653,186192,199614,209127,217621,230451,242015,253173,265424,275939,287409,299111,309568,321133,333441,344148,356389,367859,378812,391006,402646,413674,425596,437482,448840,460667,472563,484150,495759,507480,518941,530468,542248,554037,565554,576509,588196,599338,610958,622826,634481,645997,657613,668637,680330,692708,702910,714617,728048,737936,749653,763032,773374,784943,798296,808895,820021,832772,843821,854526,867383,878530,889711,902281,912869,923881,936828,946966,957941,971235,981741,993029,1005430,1015451,1027217,1039164,1049761,1062844,1074174],"P02":[0,4,2257,12684,18932,22975,34681,45455,49228,59099,72135,83270,95604,109256,120438,132345,146167,157907,169117,182233,192597,204867,218705,230316,241537,255356,265990,277443,291000,300805,312038,325808,335639,346448,360342,370611,380782,394671,405209,415609,429394,439321,449555,463254,473296,483251,496947,507471,517590,531351,541996,552159,565914,577066,587562,600916,612169,622525,635617,647681,658352,671250,683659,694330,707496,719538,729562,742662,755304,766001,778532,790414,800509,812792,824584,835598,848103,859800,870654,882635,894821,905743,917542,930287,940840,952236,965405,975826,987232,1000853,1010798,1022097,1035473,1045634,1057137,1070364,1080871,1092414,1106108,1116791,1127766],"P03":[0,12,2221,14339,22836,28028,41056,48695,53281,62396,72326,79008,86105,94703,98249,103925,109320,116076,125243,133782,138916,144301,156197,166689,174219,184050,195031,205093,216420,224776,234807,247857,257235,267164,279981,286519,296146,309531,319025,326894,339313,351911,361605,372966,382218,393353,405872,416164,428075,439921,450297,462035,472674,480259,492998,504242,514285,526207,537147,544900,556821,569328,576704,587841,600524,611015,622268,634597,643480,653433,665832,676159,685978,698614,707748,716915,729485,741267,750346,762888,772824,781836,793499,804634,813456,825367,836803,845414,857911,869035,877257,889427,900656,909228,921578,933976,942096,954225,966106,972893,984981]}
let pairedTick=-1
function compare(){
 const t=Math.min(50000,Math.floor(frame.tick/500)*500)
 if(t===pairedTick)return
 pairedTick=t
 const match=frames[nearest(t)]
 $('compare').hidden=!(t&&match.tick===t&&run.seed===11989&&roster.every((p,i)=>priorPoints[p.id]&&run.players[i].room===({P01:0,P02:8,P03:2})[p.id]))
 if($('compare').hidden)return
 const data=match.scores.map((s,i)=>[priorPoints[roster[i].id][t/500],s.upgrades])
 const top=Math.max(1,...data.flat())
 $('paired').textContent=T(t)+(frame.tick>50000?' · 最後共同時間':'')
 $('pairJumps').innerHTML=[10000,20000,30000,45000,50000].filter(x=>x<=run.end).map(x=>jump(x)).join('')
 $('bars').innerHTML=data.map(([prev,cur],i)=>{
   const pct=prev?(cur-prev)*100/prev:0
   const diff=prev?(pct>0?'+':'')+pct.toFixed(1)+'%':'—'
   return '<section style="--hue:'+color[i]+'"><div class="row"><strong>'+team[i]+'</strong><b>'+diff+'</b></div>'+
    [prev,cur].map((v,j)=>'<div class="barline '+(j?'':'old')+'"><small>V'+(9+j)+'</small><span><i style="width:'+v/top*100+'%"></i></span><b>'+fmt(v)+'</b></div>').join('')+'</section>'
 }).join('')
}
function tables(){
 compare()
 $('until').textContent=T(frame.tick)
 $('results').innerHTML=frame.scores.map((s,i)=>{
   const m=run.players[i].milestones
   return '<tr><td style="color:'+color[i]+'">'+team[i]+'</td><td>'+s.seen+' / '+neutral.length+'</td>'+
   ['firstHarvest','firstReturn','reserved','rcl5'].map(k=>'<td>'+(m[k]<=frame.tick?jump(m[k]):'—')+'</td>').join('')+
   [s.remoteHarvest,s.returned,s.upgrades].map(v=>'<td>'+fmt(v)+'</td>').join('')+'</tr>'
 }).join('')
 $('citytable').innerHTML=frame.scores.map((s,i)=>{
  const m=run.players[i].milestones
  return '<tr><td style="color:'+color[i]+'">'+team[i]+'</td>'+
   ['gcl2','second','online','localBirth'].map(k=>'<td>'+(m[k]<=frame.tick?jump(m[k]):'—')+'</td>').join('')+
   [s.cityHarvest,s.cityUpgrades,s.damage,s.wounds,s.assaults].map(x=>'<td>'+fmt(x)+'</td>').join('')+'</tr>'
 }).join('')
 $('contest').innerHTML=neutral.map(j=>{
   const c=frame.contest[j]
   return '<tr><td><button data-j="'+j+'">'+run.rooms[j]+'</button></td>'+
   [...frame.scores.map(s=>s.byRoom[j]),c.ticks,c.same,c.triple].map(v=>'<td>'+fmt(v)+'</td>').join('')+
   '<td>'+(frame.rooms[j].city>=0?team[frame.rooms[j].city]+'領有':team[frame.rooms[j].holder]||'—')+'</td></tr>'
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
 const extra=['gcl','cities','citySpawns','cityBirths','cityHarvest','cityUpgrades','attacks','damage','wounds','assaults','armyCost','expansionCost','guards','fields','flowMoves','relays']
 const rows=[['tick','player_id','player_color','policy','rcl','progress','upgrades','harvest','remote','returned','spawn_cost','alive','outside','scouted','targets','missing_event_ticks_cumulative',...neutral.map(j=>'harvest_'+run.rooms[j]),...neutral.map(j=>'holder_'+run.rooms[j]),...extra,...neutral.map(j=>'city_'+run.rooms[j]),...neutral.map(j=>'rcl_'+run.rooms[j])]]
 for(const f of frames)f.scores.forEach((s,i)=>rows.push([f.tick,roster[i].id,team[i],run.players[i].policy,s.rcl,s.progress,s.upgrades,s.harvested,s.remoteHarvest,s.returned,s.spent,s.alive,s.outside,s.seen,s.targets.map(j=>run.rooms[j]).join('|'),gaps(0,f.tick).reduce((n,g)=>n+g.to-g.from+1,0),...neutral.map(j=>s.byRoom[j]),...neutral.map(j=>roster[f.rooms[j].holder]?.id||''),...extra.map(k=>s[k]),...neutral.map(j=>roster[f.rooms[j].city]?.id||''),...neutral.map(j=>f.rooms[j].rcl)]))
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff',rows.map(r=>r.join(',')).join('\r\n')],{type:'text/csv'}))
 a.download='empire-v10-'+run.seed+'-'+run.end+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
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
 const [meta,...blocks]=$('record').textContent.trim().split('\n')
 run=JSON.parse(meta)
 roster=identities(run.players)
 team=roster.map(p=>p.name);color=roster.map(p=>p.color)
 names=run.rooms
 neutral=run.rooms.map((_,j)=>j).filter(j=>owner(j)<0)
 frames=[]
 for(const block of blocks){
   const bytes=Uint8Array.from(atob(block),c=>c.charCodeAt(0))
   const text=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
   frames.push(...text.trim().split('\n').map(v=>JSON.parse(v)))
 }
 if(frames.length!==run.frameCount||frames.at(-1).tick!==run.end)throw Error('回放長度錯誤')
 $('status').innerHTML='<b>'+(run.verified?(run.gaps?.length?'續跑完賽':'已驗證'):'階段回放')+'</b>　'+T(run.end)+'　/　'+fmt(frames.length)+' 幀'
 if(!run.verified){
   const b=document.createElement('button')
   b.id='reload';b.textContent='更新進度 ↻';b.title='每 1,000 tick 寫入新資料。點擊重新載入並跳至最新時刻。'
   b.onclick=()=>{location.hash='t='+run.limit;location.reload()}
   $('status').append(b)
 }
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
 seek(t>0?t:Math.min(run.end,run.players[0].milestones.online||run.players[0].milestones.second||run.players[0].milestones.firstStrike||1500))
}
init().catch(e=>{$('status').textContent='無法開啟資料，請使用新版 Edge 或 Chrome。'+e.message;console.error(e)})
}
