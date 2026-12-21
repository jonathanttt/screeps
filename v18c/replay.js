'use strict'
const $=id=>document.getElementById(id),fmt=x=>x==null?'—':x.toLocaleString('zh-TW')
const colors=['#ffbd6b','#73c1ff','#c69afa','#fb9667','#d9e7f3','#6fe8c9','#ff515d','#fd89b2']
const roles=['礦工','搬運','升級','工程','預約','偵察','攻擊兵','補師']
const symbols='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const kinds={partial:'半塔',none:'無塔',ready:'雙塔'},keys=Object.keys(experiment).filter(k=>k!=='maps')
const modes={protected:'安全模式',evacuate:'停孵・撤離',clearance:'確認安全',restart:'補員復產',recall:'召回',peace:'日常派工',normal:'一般排程'}
const selectKey=()=>$('stage').value+'-'+$('safe').value
const bg=experiment.maps.map(map=>{
  const tile=document.createElement('canvas');tile.width=tile.height=800
  const g=tile.getContext('2d')
  g.fillStyle='#0d1f29';g.fillRect(0,0,800,800)
  for(let i=0;i<2500;i++){
    const n=Number(map.terrain[i])
    g.fillStyle=n&1?'#070f16':n&2?'#263b30':'#122832'
    g.fillRect(i%50*16,Math.floor(i/50)*16,n&1?16:15,n&1?16:15)
  }
  for(const [type,x,y] of map.objects){
    const a=x*16+8,b=y*16+8
    if(type==='road'){g.fillStyle='#657988';g.fillRect(a-8,b-8,16,16);continue}
    if(type==='source'){g.fillStyle='#ffd35d';g.fillRect(a-8,b-8,16,16);continue}
    if(type==='controller'){g.save();g.translate(a,b);g.rotate(Math.PI/4);g.fillStyle='#bd9aff';g.fillRect(-9,-9,18,18);g.restore();continue}
    circle(g,a,b,type==='spawn'?13:6,type==='spawn'?'#72e9c2':'#9dc3dc','#07161e')
    if(type==='spawn')circle(g,a,b,7,'white','#142e35')
  }
  return tile
})
function circle(g,x,y,r,stroke,fill){
  g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=fill;g.fill();g.strokeStyle=stroke;g.lineWidth=3;g.stroke()
}
function frame(v,f){
  const room=$('room').selectedIndex,g=$('map'+v).getContext('2d')
  g.drawImage(bg[room],0,0)
  const [t,bank,deaths,progress,units,sites,phase,safe]=f
  if(!room)for(const [x,y,done,value] of sites){
    const a=x*16,b=y*16
    g.strokeStyle=done?'#8fffdc':'#ffe3a1';g.lineWidth=3;g.fillStyle=done?'#49bca4':'#172934'
    g.fillRect(a-2,b-2,20,20);g.strokeRect(a-2,b-2,20,20)
    g.fillStyle='#facc62';g.fillRect(a,b+16-16*value/(done?1000:5000),16,16*value/(done?1000:5000))
  }
  let count=0
  for(let i=0;i<units.length;i+=3){
    const k=symbols.indexOf(units[i]),kind=k%8
    if(Math.floor(k/8)!==room)continue
    const x=symbols.indexOf(units[i+1])*16+8,y=symbols.indexOf(units[i+2])*16+8
    if(kind>=6){g.shadowBlur=17;g.shadowColor=colors[kind]}
    else count++
    circle(g,x,y,kind>=6?10:7,'#08131e',colors[kind]);g.shadowBlur=0
    if(kind>=6){g.fillStyle='#fff';g.fillRect(x-5,y-1.5,10,3);if(kind===7)g.fillRect(x-1.5,y-5,3,10)}
  }
  const site=sites.find(o=>!o[2]),built=sites.filter(o=>o[2]).length
  const tower=site?(built?'Ⅱ ':'')+fmt(site[3]):built+' 座'
  $('phase'+v).textContent=(safe?'安全模式':modes[phase])+' · 本房 '+count+' 隻'
  $('stat'+v).innerHTML=[['陣亡',deaths],['能源池',bank],['升級增量',progress],['塔進度',tower]].map(([l,x])=>l+'<b>'+fmt(x)+'</b>').join('')
}
let movie=null,playing=false,sequence=0,clock=1,last=0,raf=0
function pause(){if(raf)cancelAnimationFrame(raf);raf=0;playing=false;$('play').textContent='播放'}
function at(t){return Math.max(0,Math.min(719,t<=450?Math.floor(t)-1:449+Math.floor((t-450)/5)))}
function render(){
  if(!movie)return
  const i=+$('seek').value
  for(const v of ['B','C'])frame(v,movie[v][i])
  $('tick').textContent='T'+fmt(movie.B[i][0])+' / 1,800'
}
function jump(t){pause();clock=t;$('seek').value=at(t);render()}
function next(ms){
  if(!playing)return
  clock=Math.min(1800,clock+Math.min(200,ms-last)*Number($('speed').value)/1000)
  last=ms
  const i=at(clock)
  if(i!==+$('seek').value){$('seek').value=i;render()}
  if(clock>=1800)pause()
  else raf=requestAnimationFrame(next)
}
function showTime(v,k){return v[k]==null?null:v.secure+v[k]}
async function load(t=1){
  pause();const key=selectKey(),s=experiment[key],seq=++sequence
  movie=null;for(const v of ['B','C']){$('map'+v).getContext('2d').clearRect(0,0,800,800);$('phase'+v).textContent='';$('stat'+v).innerHTML=''}$('tick').textContent='讀取中';$('jumps').innerHTML='';$('play').disabled=$('seek').disabled=true;$('hint').textContent='讀取回放中…'
  for(const tr of document.querySelectorAll('#rows tr'))tr.classList.toggle('selected',tr.dataset.key===key)
  try{
    const r=await fetch(key+'.json')
    if(!r.ok)throw Error('load')
    const pair=await r.json()
    if(seq!==sequence)return
    movie=pair
    $('play').disabled=$('seek').disabled=false
    const jumps=[['入侵',1],['C 解危',s.C.secure],['B 解危',s.B.secure],['C 復升',showTime(s.C,'upgradeAfter')],['B 復升',showTime(s.B,'upgradeAfter')],['結算',1800]]
    $('jumps').innerHTML=jumps.map(([name,t])=>'<button data-t="'+t+'">'+name+' T'+fmt(t)+'</button>').join('')
    $('hint').textContent='危險期孵化支出　B '+fmt(s.B.exposedSpend)+' → C '+fmt(s.C.exposedSpend)+'　·　C 主房平民跨房撤離 '+s.C.evacuated+' 隻，返回 '+s.C.back+' 隻。'
    jump(t)
  }catch(e){if(seq===sequence)$('hint').textContent='無法讀取這場回放，請重新整理頁面。'}
}
$('legend').innerHTML=roles.map((s,i)=>'<span><i style="background:'+colors[i]+'"></i>'+s+'</span>').join('')+'<span>□ 塔／工地</span><span>◆ 控制器</span><span>◎ Spawn</span>'
$('rows').innerHTML=keys.map(k=>{
  const s=experiment[k],label=kinds[k.split('-')[0]]+(k.endsWith('locked')?' · 無保護':' · 可保護')
  const values=v=>[v.losses,v.cost,showTime(v,'harvestAfter'),showTime(v,'upgradeAfter'),v.progress]
  return '<tr data-key="'+k+'"><td><button>'+label+'</button></td>'+values(s.B).map((x,i)=>'<td><span class="b">'+fmt(x)+'</span> → <span class="c">'+fmt(values(s.C)[i])+'</span></td>').join('')+'</tr>'
}).join('')
$('rows').onclick=e=>{const tr=e.target.closest('tr');if(!tr)return;[$('stage').value,$('safe').value]=tr.dataset.key.split('-');load();$('player').scrollIntoView()}
$('jumps').onclick=e=>{if(movie&&e.target.dataset.t)jump(+e.target.dataset.t)}
$('stage').onchange=$('safe').onchange=()=>load()
$('room').onchange=render
$('seek').oninput=()=>jump(movie.B[+$('seek').value][0])
$('play').onclick=()=>{
  if(!movie)return
  if(playing)return pause()
  if(clock>=1800)jump(1)
  playing=true;last=performance.now();$('play').textContent='暫停';raf=requestAnimationFrame(next)
}
$('share').onclick=async()=>{
  if(!movie)return
  const hash='#'+[selectKey(),movie.B[+$('seek').value][0],$('room').selectedIndex].join('/')
  history.replaceState(null,'',hash)
  try{await navigator.clipboard.writeText(location.href);$('share').textContent='已複製'}catch{$('share').textContent='請複製網址列'}
  setTimeout(()=>$('share').textContent='複製此刻連結',1800)
}
const [start,t,room]=location.hash.slice(1).split('/')
if(keys.includes(start))[$('stage').value,$('safe').value]=start.split('-')
$('room').selectedIndex=/^[0-4]$/.test(room)?Number(room):0
load(Math.max(1,Math.min(1800,Number(t)||1)))
