'use strict'
const $=id=>document.getElementById(id)
const names={buffered:'V18 ＋ V15 儲備',v18:'V18',v19b:'V19B',v19c:'V19.C',v20:'V20',v21:'V21',combined:'合併版','v19c-floor':'C 保留升級工','v19b-no-roi':'B 不限回本','v19b-no-forecast':'B 忽略在途','v19b-no-priority':'B 取消優先'}
const detail={v18:'研究基線',v19b:'預測與優先',v19c:'分階段調車',v20:'投資回報',v21:'道路與站位',combined:'三項同開'}
const fmt=n=>n==null?'—':Number(n).toLocaleString('en-US'), pct=(a,b)=>((a-b)*100/b).toFixed(1)+'%'
const opt=(n,text)=>'<option value="'+n+'">'+text+'</option>'
const sum=(a,k)=>a.reduce((t,r)=>t+r[k],0)
const table=(head,rows)=>'<table><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
let data,map,games=[],side=0,t=24000,end=30000,playing=false,token=0,frameId=0
const cache=new Map(),tiles=[],palette=['#73efc1','#78b1ff']
const canvases=[...document.querySelectorAll('article canvas')]
function terrain(str){
 const el=document.createElement('canvas')
 el.width=el.height=900
 const c=el.getContext('2d')
 c.fillStyle='#192e37';c.fillRect(0,0,900,900)
 for(let k=0;k<2500;k++){
  let wall=+str[k]&1,x=k%50*18,y=Math.floor(k/50)*18
  c.fillStyle=wall?'#0a151e':str[k]==='2'?'#374a36':'#1c333c'
  c.fillRect(x,y,wall?18:17,wall?18:17)
  if(wall&&k>=50&&!(+str[k-50]&1)){
    c.fillStyle='#334555';c.fillRect(x,y,18,1.4)
  }
 }
 return el
}
function render(canvas,f,room){
 const c=canvas.getContext('2d'),all=room===-1
 c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,900,900)
 function dot(x,y,color,r,edge='#0c131d',w=.1){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2)
  c.fillStyle=color;c.fill()
  if(w){c.strokeStyle=edge;c.lineWidth=w;c.stroke()}
 }
 for(let j=0;j<9;j++){
  if(!all&&j!==room)continue
  const [mines,units,buildings,piles,traces,holder,reserve]=f[2][j]
  const cell=all?5.93:18
  c.setTransform(cell,0,0,cell,all?j%3*300+2:0,all?Math.floor(j/3)*300+2:0)
  c.drawImage(tiles[j],0,0,50,50)
  c.save();c.translate(.5,.5)
  if($('trails').checked){
   c.globalAlpha=.5;c.lineWidth=all?.38:.124;c.setLineDash(all?[]:[.22,.15])
   for(const k of traces){
    const a=Math.floor(k/5000),b=Math.floor(k/2)%2500
    c.strokeStyle=palette[k%2];c.beginPath();c.moveTo(a%50,Math.floor(a/50));c.lineTo(b%50,Math.floor(b/50));c.stroke()
   }
   c.globalAlpha=1;c.setLineDash([])
  }
  for(const [x,y,kind,i,n] of buildings){
   if(kind==='road'){c.fillStyle='#d1c9b3';c.fillRect(x-.38,y-.38,.76,.76)}
   else if(kind.endsWith('Site')){c.lineWidth=.1;c.strokeStyle='#f6c579';c.strokeRect(x-.4,y-.4,.8,.8)}
   else if(kind==='storage'){c.fillStyle='#fcdb91';c.fillRect(x-.64,y-.64,1.28,1.28);c.fillStyle='#412b16';c.fillRect(x-.36,y-.36,.72,.72)}
   else dot(x,y,n?'#ffdb76':'#1d3040',.38,palette[i],.11)
  }
  for(const [x,y,n] of piles)dot(x,y,'#152632',.14+Math.min(.35,n/800),'#ffbb55',.08)
  const [cx,cy]=map.controllers[j]
  c.save();c.translate(cx,cy);c.rotate(Math.PI/4);c.fillStyle='#c6a1ff';c.fillRect(-.64,-.64,1.28,1.28);c.restore()
  if(holder>=0){c.fillStyle=palette[holder];c.font='1.3px system-ui';c.fillText(reserve,Math.min(44,cx+1),cy)}
  for(const [i,[x,y]] of map.coords[j].entries()){
    c.fillStyle=mines[i]?'#ffca59':'#725e37';c.fillRect(x-.56,y-.56,1.12,1.12)
    if(!all){c.font='bold .94px system-ui';c.fillStyle='#ffe8a3';c.fillText(fmt(mines[i]),Math.min(x+1,45),y+.32)}
  }
  map.players.forEach(({room:home,spawn:[x,y]},i)=>{
   if(j!==home)return
   dot(x,y,'#0b1822',.82,palette[i],.18);dot(x,y,'#ecfaff',.42)
  })
  for(const [pos,n,load] of units){
   const x=pos%50,y=Math.floor(pos/50)
   dot(x,y,palette[Math.floor(n/5)],all?.59:.4)
   if(!all){
     if(load)dot(x,y,'#fff4bf',.18,'',0)
     if(n%5===2)dot(x,y-.25,'#d4b0ff',.13,'',0)
     if(n%5===0)dot(x,y-.25,'#ffb229',.13,'',0)
   }
  }
  c.restore()
  if(all){
   c.fillStyle='#091421d9';c.fillRect(0,0,10,3.5);c.fillStyle='#c8d5e2';c.font='2.3px system-ui';c.fillText(map.rooms[j],.8,2.6)
  }
 }
}
function nearest(game){
 let a=0,b=game.frames.length
 while(a<b-1){let h=(a+b)>>1;if(game.frames[h][0]<=t)a=h;else b=h}
 return game.frames[a]
}
function draw(){
 if(!games.length)return
 $('time').textContent='T'+fmt(Math.floor(t));$('slider').value=t
 canvases.forEach((canvas,i)=>{
  const f=nearest(games[i])
  if(frameId&&canvas.dataset.tick===String(f[0]))return
  canvas.dataset.tick=f[0]
  render(canvas,f,+$('room').value)
  const [rcl,,u,w,alive,store,,,returned,roads]=f[1][side]
  const el=canvas.parentElement
  el.querySelector('b').textContent='RCL '+rcl+' · T'+fmt(f[0])
  el.querySelector('.stats').innerHTML=[['升級點數',u],['升級 WORK',w],['外採跨界淨入',returned],['已鋪道路',roads],['在役單位',alive],['基地存量',store],['距 RCL 5',Math.max(0,585200-u)],['Storage',f[1][side][11]]].map(([k,v])=>'<div>'+k+'<strong>'+fmt(v)+'</strong></div>').join('')
 })
}
function play(state){
 playing=state
 $('play').textContent=playing?'暫停':'播放'
 cancelAnimationFrame(frameId);frameId=0
 if(!state)return
 if(t>=end)t=1
 let before=performance.now()
 function step(now){
  t=Math.min(end,t+Math.min(now-before,300)*Number($('speed').value)/1000)
  before=now;draw()
  if(t>=end)play(false);else frameId=requestAnimationFrame(step)
 }
 frameId=requestAnimationFrame(step)
}
function here(){
 const v=[$('seed').value,side,$('left').value,$('right').value,Math.floor(t),$('room').value]
 return '#'+v.join('/')
}
function seek(x){play(false);t=Math.max(1,Math.min(x,end));draw();history.replaceState(null,'',here())}
async function receive(k){
 const info=map.games[k]
 if(cache.has(info.file))return cache.get(info.file)
 const res=await fetch(info.file)
 if(!res.ok)throw Error('HTTP '+res.status)
 const bytes=await res.arrayBuffer()
 const digest=await crypto.subtle.digest('SHA-256',bytes)
 if(Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')!==info.sha256)throw Error('回放校驗不符')
 const r=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
 if(r.variant!==k||r.end!==info.end)throw Error('版本不符')
 if(cache.size>=4)cache.delete(cache.keys().next().value)
 cache.set(info.file,r)
 return r
}
function phase(){
 const rows=data.phase.filter(x=>x.seed===$('seed').value*1&&x.side===(side?'SE':'NW'))
 $('which').textContent=$('seed').value+' '+(side?'東南':'西北')+'　各版本共同處於 RCL 4 的 T'+fmt(rows[0].from)+' 至 T'+fmt(rows[0].to)+'。切換上方地圖或起點會一併更新。'
 $('phase').innerHTML=table(['版本','升級點數','本地採收','外礦淨額','平均 WORK','空手率','停頓 tick'],rows.map(r=>[names[r.variant],fmt(r.upgrades),fmt(r.local),fmt(r.net),r.work,r.dryPct.toFixed(1)+'%',fmt(r.stalledTicks)]))
}
function error(e){$('status').textContent='讀取失敗。'+e.message+'，請重新整理或使用近期版本的瀏覽器。'}
async function load(){
 play(false)
 const seq=++token,keys=[$('left').value,$('right').value]
 phase();games=[]
 $('status').textContent='正在讀取並校驗回放…';$('play').disabled=true
 document.querySelector('.panels').style.opacity='.45'
 try{
  const pair=await Promise.all(keys.map(receive))
  if(seq!==token)return
  games=pair;end=Math.min(...games.map(g=>g.end));$('slider').max=end
  const stops=[['開局',1]]
  keys.forEach((k,i)=>{
   const m=map.games[k].milestones[side]
   for(let l=3;l<=5;l++)if(m['rcl'+l]<=end)stops.push([(i?'右':'左')+' RCL '+l,m['rcl'+l]])
  })
  if(end>30000)stops.push(['T30,000',30000],['T40,000',40000])
  stops.push(['終局',end])
  $('jumps').innerHTML=stops.sort((a,b)=>a[1]-b[1]).map(([label,n])=>'<button data-t="'+n+'">'+label+'</button>').join('')
  document.querySelector('.panels').style.opacity='1'
  $('status').textContent='';$('play').disabled=false;seek(t)
 }catch(e){if(seq===token)error(e)}
}
function setup(seed,i,l,r,tick,room){
 const prev=map
 map=data.maps[seed]||data.maps[data.seeds[0]]
 $('seed').value=data.maps[seed]?seed:data.seeds[0]
 side=Number(i)===1?1:0
 t=Number(tick)||24000
 document.querySelectorAll('[data-seat]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.seat===side)))
 if(prev!==map){
  tiles.length=0
  for(const str of map.terrain)tiles.push(terrain(str))
  $('room').innerHTML=opt(-1,'九宮格')+map.rooms.map((name,j)=>opt(j,name+(!j?' 西北家':j===8?' 東南家':map.players.some(p=>p.target===j)?' 外礦':''))).join('')
 }
 $('room').value=(Number.isInteger(+room)&&room>=-1&&room<=8)?room:map.players[side].room
 const opts=Object.keys(map.games).map(k=>opt(k,names[k]+(detail[k]?' · '+detail[k]:''))).join('')
 for(const [id,v] of [['left',l],['right',r]]){
  $(id).innerHTML=opts;$(id).value=Object.hasOwn(map.games,v)?v:id==='left'?'v18':data.main.at(-1)
 }
 return load()
}
function summary(){
 const rows=data.rows.filter(r=>r.tick===30000)
 if(!rows.length)return
 const group=v=>rows.filter(r=>r.variant===v)
 const totals=v=>sum(group(v),'gap')
 const best=data.main.slice().sort((a,b)=>totals(a)-totals(b))[0]
 const fastest=Math.max(...data.main.map(v=>sum(group(v),'onTime')))
 const base=group('v18')
 $('headline').innerHTML='八處合計，<b>'+names[best]+'</b> 的升級缺口最小，為 <b>'+fmt(totals(best))+'</b> 點。V18 缺 '+fmt(totals('v18'))+' 點。達標數最高為 <b>'+fastest+' / 8</b>。'
 const stat=(v,from)=>{
    const a=data.windows.filter(x=>x.variant===v&&x.start>=from&&x.start<from+10000)
    const floors=base.map(b=>Math.min(...a.filter(x=>x.seed===b.seed&&x.side===b.side).map(x=>x.rate)))
    const avg=k=>sum(a,k)/(2000*a.length)
    const result=[avg('available'),floors.reduce((p,q)=>p+q,0)/floors.length,avg('remoteNet'),avg('upgrades')]
    return [names[v]+' · '+from/1000+'–'+(from+10000)/1000+'k',...result.map(x=>x.toFixed(2)),(100*sum(a,'ready')/sum(a,'observations')).toFixed(1)+'%']
 }
 $('flow').innerHTML=table(['版本與時段','可分配淨流入','低谷','外礦淨額','升級速度','孵化池可用率'],[...data.main.map(v=>stat(v,20000)),stat('v18',30000),stat('v20',30000)])
 const long=v=>data.windows.filter(r=>r.start>=30000&&r.variant===v)
 const wins=base.filter(b=>{
    const total=v=>sum(long(v).filter(r=>r.seed===b.seed&&r.side===b.side),'available')
    return total('v20')>total('v18')
 }).length
 $('flowText').textContent='T30,000 至 T40,000，V20 有 '+wins+' / 8 個起點的可分配淨流入高於 V18。最後 5,000 tick 另列，避免把接近實驗結束時的縮手算成長期優勢。'
 $('lead').innerHTML='T30,000 至 T40,000 期間，每個起點平均每 tick 可分配的能源從 V18 的 <b>'+stat('v18',30000)[1]+'</b> 變為 V20 的 <b>'+stat('v20',30000)[1]+'</b>。'
 const {rows:dimensions,effects,pilot:balances}=data.verdict
 $('scorecard').innerHTML=table(['指標','V18 基線','最佳單項','合併版','相較最佳單項'],dimensions)
 $('trade').textContent=balances.map((a,i)=>(i?'東南':'西北')+'晚 '+fmt(a.later)+' tick 升到 RCL 5，T45,000 儲存 '+fmt(a.storage)+' 能源').join('。')+'。'
 $('effects').innerHTML=table(['策略','西北升級差','東南升級差','停頓差'],effects.map(([k,...values])=>[
  '<button data-show="487308/0/'+(k==='v19c-floor'?'v19c':'v19b')+'/'+k+'/24000">'+names[k]+' ↗</button>',...values.map(n=>(n>0?'+':'')+fmt(n))]))
 const pilot=data.rows.filter(r=>r.tick===45000&&r.seed===487308&&['v18','buffered'].includes(r.variant))
 $('pilot').innerHTML=table(['487308 · T45,000','RCL 5','倉儲','全體攜帶','升級點數','本地採收','外礦淨額','建造支出'],pilot.map(r=>[names[r.variant]+' '+(r.side==='NW'?'西北':'東南'),...['rcl5','vault','carry','upgrades','local','net','build'].map(k=>fmt(r[k]))]))
 const matrix=base.map(b=>[b.seed+(b.side==='NW'?' 西北':' 東南'),...data.main.map(v=>{
   const r=group(v).find(r=>r.seed===b.seed&&r.side===b.side)
   return '<button data-show="'+[r.seed,+(r.side==='SE'),'v18',v,r.rcl5||30000].join('/')+'" class="'+(r.onTime?'won':'')+'">'+(r.onTime?'T':'欠 ')+fmt(r.rcl5??r.gap)+'</button>'
 })])
 for(const [title,k] of [['達標數','onTime'],['總缺口','gap'],['總升級','upgrades']])matrix.push([title,...data.main.map(v=>fmt(sum(group(v),k)))])
 $('matrix').innerHTML=table(['起點',...data.main.map(v=>names[v])],matrix)
 const merged=group('combined')
 $('judge').textContent='比 V18 少欠升級點數的起點有 '+merged.filter((r,i)=>r.gap<base[i].gap).length+' 處（合併版）。達標後的額外產出只算進總升級，不能抵消其他起點的缺口。'
 $('merge').textContent='以 V18 為共同基線，依序套用 V19.C 調車、V20 招募與續約、V21 布局。三項同時開啟後，總缺口相較 V18 變化 '+pct(totals('combined'),totals('v18'))+'。合併版還需要在未用過的地圖和入侵情境驗證，才考慮移植到正式服。'
 const money=[]
 for(const tick of [30000,40000,45000])for(const v of ['v18','v20']){
   const a=data.rows.filter(r=>r.variant===v&&r.tick===tick)
   money.push(['T'+fmt(tick)+' · '+names[v],...['upgrades','local','net','spawn','liquid','carry'].map(k=>fmt(sum(a,k)))])
 }
 $('money').innerHTML=table(['時間與版本','升級點數','本地採收','外礦淨額','孵化支出','可用存量','單位攜帶'],money)
 const amt=(v,k)=>sum(data.rows.filter(r=>r.variant===v&&r.tick===45000),k)
 $('returns').textContent='T45,000 的 V20 相較 V18，升級量變化 '+pct(amt('v20','upgrades'),amt('v18','upgrades'))+'，外礦淨額變化 '+pct(amt('v20','net'),amt('v18','net'))+'。'
 $('roads').innerHTML=table(['版本','道路格','沼澤路','平均補能站位','建造支出','維修支出','總升級'],['v18','v21','combined'].map(v=>{
   const a=group(v)
   return [names[v],sum(a,'roads'),sum(a,'swampRoads'),(sum(a,'minStops')/a.length).toFixed(2),fmt(sum(a,'build')),fmt(sum(a,'repair')),fmt(sum(a,'upgrades'))]
 }))
 $('examples').innerHTML=[['487308/0/v18/v19b/24000','看升級斷代'],['487308/0/v19c/v19c-floor/24000','測接班順位'],['487308/1/v19b/v19b-no-priority/26000','關閉優先交貨'],['801095/0/v18/v20/40000','看長期收益'],['836950/1/v18/v21/29000','比基地布局']].map(([key,text])=>'<button data-show="'+key+'">'+text+' ↗</button>').join('')
}
function start(d){
 data=d
 $('seed').innerHTML=data.seeds.map(s=>opt(s,s)).join('')
 $('left').onchange=$('right').onchange=load
 $('seed').onchange=()=>setup($('seed').value,side,$('left').value,$('right').value,t)
 $('room').onchange=$('trails').onchange=()=>seek(t)
 $('slider').oninput=()=>seek(+$('slider').value)
 $('play').onclick=()=>play(!playing)
 $('share').onclick=async()=>{
   history.replaceState(null,'',here())
   try{await navigator.clipboard.writeText(location.href);$('share').textContent='已複製'}catch{$('share').textContent='請複製網址'}
   setTimeout(()=>$('share').textContent='複製連結',2000)
 }
 for(const canvas of canvases)canvas.onclick=e=>{
   $('room').value=$('room').value==='-1'?Math.floor(e.offsetY/canvas.clientHeight*3)*3+Math.floor(e.offsetX/canvas.clientWidth*3):-1
   seek(t)
 }
 document.body.addEventListener('click',e=>{
  const q=e.target.dataset
  if(q.seat)setup($('seed').value,q.seat,$('left').value,$('right').value,t)
  if(q.t)seek(+q.t)
  if(q.show){setup(...q.show.split('/'));$('lab').scrollIntoView()}
 })
 summary()
 const hash=location.hash.slice(1)
 if(['cash','strategy','growth','results','long','pilotStudy'].includes(hash)){
   setup(801095,0,'v18','v20',40000).then(()=>$(hash).scrollIntoView())
   return
 }
 if(hash==='long')setup(801095,0,'v18','v20',40000)
 else setup(...hash.split('/'))
}
fetch('data.json').then(r=>r.json()).then(start).catch(error)
