
const data={"d0":{"label":"西北 搶占　／　東南 動態","end":2500,"path":"d0-186fc1cc.bin","hash":"186fc1cc357b7f58329b633dc57d5020c12b1bb8","size":72376},"d1":{"label":"西北 動態　／　東南 搶占","end":2500,"path":"d1-31bb89cd.bin","hash":"31bb89cd0d7fcd0dd880a51e6752348974b91dd0","size":70396},"41019base":{"label":"V9 原版","end":33770,"path":"41019base-97a62926.bin","hash":"97a62926c064b8a05ec0f6b5d800b6cec8c1e322","size":1078314},"41019both":{"label":"V10 站點＋流場","end":31800,"path":"41019both-fe9f5511.bin","hash":"fe9f55111cb23217e3c2c54e2f25e9f8f13f61e0","size":793404},"41019flow":{"label":"僅流場","end":31719,"path":"41019flow-848adf3e.bin","hash":"848adf3e338794a0e2c17762577e8fcedacb9ab5","size":790516},"41019hub":{"label":"僅站點","end":33543,"path":"41019hub-4e377589.bin","hash":"4e3775894e6a1acb0e8ca384385788c8284270b3","size":1048658},"59366base":{"label":"V9 原版","end":33932,"path":"59366base-8f4ac7f7.bin","hash":"8f4ac7f74367f4afec000dc8983786ffcba7a0ba","size":1342904},"59366both":{"label":"V10 站點＋流場","end":32741,"path":"59366both-917d4b8b.bin","hash":"917d4b8b178e69f6050565930b72fff97263115a","size":1106697}},$=k=>document.getElementById(k),main=$('maps')
const options=[['11989　搶占 vs 動態 · 換邊','d0','d1'],['41019　V9 vs V10','41019base','41019both'],['41019　流場 vs 流場＋站點','41019flow','41019both'],['41019　V9 vs 僅站點','41019base','41019hub'],['41019　V9 vs 僅流場','41019base','41019flow'],['59366　V9 vs V10','59366base','59366both']].filter(a=>data[a[1]])
options.forEach(([name],i)=>$('mode').add(new Option(name,i)))
const colors=['--west','--east'].map(k=>getComputedStyle(document.documentElement).getPropertyValue(k).trim()),fmt=n=>n.toLocaleString('en-US')
let pair=[],cursor=1,times=[],playing=false,stamp=0,version=0
async function unpack(k){
 const response=await fetch(data[k].path)
 if(!response.ok)throw Error(k+' HTTP '+response.status)
 const r=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json()
 if(r.end!==data[k].end||r.frames.at(-1).tick!==r.end)throw Error(k+' 回放不完整')
 r.title=data[k].label
 return r
}
function pause(){playing=false;$('play').textContent='▶ 播放'}
function seek(t){cursor=Math.max(1,Math.min(+$('slider').max,t));render()}
async function load(){
 pause();const ver=++version, v=+$('mode').value
 pair=[];main.replaceChildren();$('jumps').replaceChildren();$('controls').inert=true
 $('note').textContent='載入對戰紀錄…'
 const races=await Promise.all(options[v].slice(1).map(unpack))
 if(ver!==version)return
 $('controls').inert=false;pair=races; times=[...new Set(pair.flatMap(r=>r.frames.map(f=>f.tick)))].sort((a,b)=>a-b)
 $('slider').max=times.at(-1);$('rate').value=v?1000:150
 $('zoom').replaceChildren(new Option('九房全圖',-1),...pair[0].rooms.map((n,i)=>new Option(n,i)))
 main.replaceChildren()
 for(const r of pair){
  let a=document.createElement('article');a.className='lab-panel'
  a.innerHTML='<div class="row space panel"><strong>'+r.title+'</strong><span class="stat"></span></div><canvas class="map" width="900" height="900"></canvas><table><thead><tr><th>起點</th><th>RCL</th><th>累計升級</th><th>累計回運</th><th>本地採量</th><th>回運</th><th>升級</th><th>缺能</th></tr></thead><tbody></tbody></table><div class="row"><small>每 500 tick 升級</small><canvas class="spark" width="680" height="66" style="flex:1;width:0;height:42px;cursor:crosshair"></canvas></div><div class="status"></div>'
  main.append(a);r.el=a
  const c=a.querySelector('.map')
  const chart=a.querySelector('.spark')
  chart.onclick=e=>{pause();seek(e.offsetX/chart.clientWidth*times.at(-1))}
  r.samples=r.frames.filter(f=>!(f.tick%500))
  r.points=r.samples.map((f,i)=>f.scores.map((s,j)=>s.upgrades-(r.samples[i-1]?.scores[j].upgrades||0)))
  c.onclick=e=>{const box=c.getBoundingClientRect();$('zoom').value=+$('zoom').value===-1?Math.floor((e.clientX-box.x)*3/box.width)+3*Math.floor((e.clientY-box.y)*3/box.height):-1;render()}
  if(v===2&&$('zoom').options.length===10)$('zoom').add(new Option('東南礦口特寫',9))
  r.bg=document.createElement('canvas');r.bg.width=r.bg.height=900
  const ctx=r.bg.getContext('2d')
  r.terrain.forEach((s,j)=>{
   const X=j%3*300,Y=Math.floor(j/3)*300
   for(let i=0;i<2500;i++){ctx.fillStyle=['#172937','#08121a','#274437'][s[i]];ctx.fillRect(X+i%50*6,Y+Math.floor(i/50)*6,6,6)}
   ctx.strokeStyle='#617689';ctx.lineWidth=2;ctx.strokeRect(X,Y,300,300)
  })
 }
 $('jumps').replaceChildren()
 const jumps=v?[['開局',1],['遠礦',500],['預約期',4500],['T10k',10000],['T25k',25000],['東南分歧',27500],['礦口特寫',29000],['首次 RCL 5',Math.min(...pair.flatMap(r=>r.players.map(p=>p.milestones.rcl5||r.end)))],['結算',times.at(-1)]]:[['開局',1],['接觸',500],['競採',1500],['撤出',2000],['轉場後',2500]]
 for(const [label,t] of jumps){if((label==='東南分歧'||label==='礦口特寫')&&v!==2)continue;let b=document.createElement('button');b.textContent=label;b.onclick=()=>{pause();if(label==='東南分歧')$('zoom').value=8;if(label==='礦口特寫'){$('rate').value=150;$('zoom').value=9;$('layer').value='all'};seek(t)};$('jumps').append(b)}
 seek(v?10000:1500)
}
function draw(r,f){
 const c=r.el.querySelector('canvas'),ctx=c.getContext('2d'),closeup=+$('zoom').value===9,z=closeup?8:+$('zoom').value,layer=$('layer').value
 ctx.setTransform(1,0,0,1,0,0)
 if(closeup){ctx.scale(10,10);ctx.translate(-654,-684)}
 else if(z>=0){ctx.scale(3,3);ctx.translate(-(z%3)*300,-Math.floor(z/3)*300)}
 ctx.drawImage(r.bg,0,0)
 const recent=layer==='heat'?r.frames.filter(k=>k.tick%50===0&&k.tick>f.tick-500&&k.tick<=f.tick):[]
 f.rooms.forEach((room,j)=>{
  if(z>=0&&j!==z)return
  ctx.save();ctx.translate(j%3*300,Math.floor(j/3)*300)
  const x=n=>n*6+3
  for(const [a,b,t] of room.structures)if(t==='road'){ctx.fillStyle='#b59456';ctx.fillRect(x(a)-3,x(b)-3,6,6)}
  if(layer!=='heat')for(const [a,b,u,v,i] of room.trails){
   ctx.strokeStyle=colors[i]+'88';ctx.lineWidth=2.8;ctx.beginPath();ctx.moveTo(x(a),x(b));ctx.lineTo(x(u),x(v));ctx.stroke()
  }
  for(const [ix,[a,b]] of r.coords[j].entries()){if(z>=0&&!closeup){ctx.fillStyle='#f5d76c';ctx.font='bold 6px monospace';ctx.fillText(String(room.sources[ix]),Math.min(282,x(a)+6),Math.max(9,x(b)-5))}ctx.save();ctx.translate(x(a),x(b));ctx.rotate(.7854);ctx.fillStyle='#f5d76c';ctx.fillRect(-5,-5,10,10);ctx.restore()}
  const [a,b]=r.controllers[j];ctx.lineWidth=2;ctx.strokeStyle=colors[room.holder]||'#dae4ef';ctx.strokeRect(x(a)-6,x(b)-6,12,12)
  if(j===0||j===8){
    const side=j===0?0:1,[px,py]=r.players[side].spawn
    ctx.strokeStyle=colors[side];ctx.lineWidth=3;ctx.strokeRect(x(px)-9,x(py)-9,18,18)
    for(const h of r.hubs[side]){ctx.setLineDash([4,3]);ctx.beginPath();ctx.arc(x(h.x),x(h.y),26,0,7);ctx.stroke();ctx.setLineDash([])}
  }
  function circle(a,b,rad,col,empty){
   ctx.beginPath();ctx.arc(x(a),x(b),rad,0,7);ctx.fillStyle=empty?'#0d1924':col;ctx.fill()
   ctx.strokeStyle=empty?col:'#07151e';ctx.lineWidth=empty?2:1;ctx.stroke()
  }
  if(layer==='heat'){
    const density=new Map()
    for(const k of recent)for(const [type,a,b] of k.rooms[j].dots)if(type===1){let key=a+50*b;density.set(key,(density.get(key)||0)+1)}
    for(const [key,n] of density)circle(key%50,Math.floor(key/50),Math.min(10,3+n),n>4?'#ff6456':n>1?'#ffc456':'#78aedd',false)
  }else for(const [type,a,b,energy,i] of room.dots){
    if(type!==1&&type!==2&&layer==='fleet')continue
    if(closeup&&(type===4||type===5)){
      ctx.fillStyle=type===5?'#ffe28c':'#d0edff';ctx.fillRect(x(a)-2.85,x(b)-2.85,5.7,5.7)
      ctx.fillStyle='#041523';ctx.font='bold 2.2px monospace';ctx.textAlign='center';ctx.fillText(type===5?'礦':'車',x(a),x(b)-.4);ctx.fillText(energy,x(a),x(b)+2);ctx.textAlign='left'
    }else if(type===2){ctx.beginPath();ctx.moveTo(x(a),x(b)-6);ctx.lineTo(x(a)+5,x(b)+4);ctx.lineTo(x(a)-5,x(b)+4);ctx.fillStyle=colors[i];ctx.fill()}
    else circle(a,b,closeup?1.9:type===1?5.5:3.1,colors[i],type===1&&!energy)
  }
  if(closeup){ctx.fillStyle='#08121a';ctx.fillRect(656,686,36,6);ctx.font='bold 3px monospace';ctx.fillStyle='#f5d76c';ctx.fillText('礦區餘量 '+room.sources[0],658,690);ctx.restore();return}
  ctx.fillStyle='#0b131de0';ctx.fillRect(4,4,room.holder>=0?175:83,28)
  ctx.fillStyle=colors[room.holder]||'#bccddf';ctx.font='bold 19px monospace'
  ctx.fillText(r.rooms[j]+(room.holder>=0?' '+(room.holder?'SE':'NW')+' '+room.reservation:''),9,25);ctx.restore()
 })
}
function render(){
 if(!pair.length)return
 $('slider').value=cursor;$('clock').textContent='T '+fmt(Math.floor(cursor))+' / '+fmt(+$('slider').max)
 const v=+$('mode').value
 $('note').textContent=+$('zoom').value===9&&$('layer').value==='all'?'東南 W1N1（16,23）　黃格為礦工，藍格為這座礦的車，數字為攜帶能源。比較 T28,500–29,500。':$('layer').value==='heat'?'每格出現次數　藍 1　黃 2–4　紅 5 以上':!v?(cursor<2000?'看中央 W2N2，兩方都在搶同一批礦。':'T2,000 動態方撤離，左圖往東、右圖往西。'):v===2?'點「東南分歧」看 W1N1。看東南本地採量和缺能，純流場組在 T28,500 後本地採量下滑。':v===5?'兩側路段短，V10 都直送。觀察兩個方向的回運差。':'放大西北 W3N3 看接力區，再看東南 W1N1 的車流與回運。'
 const current=pair.map(r=>{
  const f=r.frames.findLast(k=>k.tick<=cursor)||r.frames[0]
  const old=r.frames.findLast(k=>k.tick<=f.tick-500)
  draw(r,f)
  const chart=r.el.querySelector('.spark'),g=chart.getContext('2d')
  g.clearRect(0,0,680,66)
  const X=t=>t/times.at(-1)*678
  const top=Math.max(1,...pair.flatMap(o=>o.points.flat()))
  for(let i=0;i<2;i++){
    g.beginPath();g.strokeStyle=colors[i];g.lineWidth=2.5
    r.points.forEach((p,k)=>{const x=X((k+1)*500),y=62-p[i]*57/top;g.lineTo(X(k*500),y);g.lineTo(x,y)})
    g.stroke()
  }
  g.fillStyle='#ffffff';g.fillRect(X(cursor),0,2,66)
  const dry=[0,8].map(j=>{
    const [a,b]=r.controllers[j]
    const workers=f.rooms[j].dots.filter(([type,x,y])=>type===3&&Math.max(Math.abs(x-a),Math.abs(y-b))<=3)
    return workers.filter(d=>d[3]<2).length+'/'+workers.length
  })
  r.el.querySelector('.stat').textContent='T '+fmt(f.tick)+(cursor>=r.end?' · 結束':'')
  r.el.querySelector('tbody').innerHTML=f.scores.map((s,i)=>'<tr class="'+(i?'east':'west')+'"><td>'+(i?'東南':'西北')+'</td><td>'+s.rcl+'</td><td>'+fmt(s.upgrades)+'</td><td>'+fmt(s.returned)+'</td><td>'+fmt(s.harvested-s.remoteHarvest-(old?old.scores[i].harvested-old.scores[i].remoteHarvest:0))+'</td><td>'+fmt(s.returned-(old?.scores[i].returned||0))+'</td><td>'+fmt(s.upgrades-(old?.scores[i].upgrades||0))+'</td><td>'+dry[i]+'</td></tr>').join('')
  const central=f.rooms[4].dots
  r.el.querySelector('.status').textContent=v?r.players.map((p,i)=>(i?'東南':'西北')+' RCL 5 '+(f.tick>=p.milestones.rcl5?'T'+fmt(p.milestones.rcl5):'未達')).join('　'):'中央單位　西北 '+central.filter(d=>!d[4]).length+'　東南 '+central.filter(d=>d[4]).length+(f.scores.some(s=>s.switched)?'　動態方已決定轉場':'')
  return f
 })
 $('delta').textContent=v&&current[0].tick===current[1].tick?'右圖升級差　'+[0,1].map(i=>{let n=current[1].scores[i].upgrades-current[0].scores[i].upgrades;return (i?'東南 ':'西北 ')+(n>0?'+':'')+fmt(n)}).join('　'):''
}
function step(dir){pause();seek(dir>0?times.find(t=>t>cursor)||times.at(-1):times.findLast(t=>t<cursor)||1)}
function frame(now){
 if(!playing)return
 if(now-stamp>=48){seek(cursor+Math.min(250,now-stamp)*+$('rate').value/1000);stamp=now}
 if(cursor>=+$('slider').max)pause();else requestAnimationFrame(frame)
}
$('play').onclick=()=>{if(!pair.length)return;if(playing)return pause();if(cursor>=+$('slider').max)seek(1);playing=true;$('play').textContent='Ⅱ 暫停';stamp=performance.now();requestAnimationFrame(frame)}
$('slider').oninput=e=>{pause();seek(+e.target.value)}
$('next').onclick=()=>step(1);$('back').onclick=()=>step(-1)
$('layer').onchange=$('zoom').onchange=render
document.onkeydown=e=>{if(!pair.length||['INPUT','SELECT','BUTTON'].includes(e.target.tagName))return
 if(e.key===' '){e.preventDefault();$('play').click()}
 if(e.key==='ArrowLeft'||e.key==='ArrowRight')step(e.key==='ArrowLeft'?-1:1)}
const keys=['duel','41019','relay','hub','flow','59366']
async function show(){
 const key=location.hash.slice(1)
 $('mode').value=key==='mine'?2:Math.max(0,keys.indexOf(key))
 try{
   await load()
   if(key==='mine'&&location.hash==='#mine')Array.from($('jumps').children).find(b=>b.textContent==='礦口特寫')?.click()
 }catch(e){$('controls').inert=false;$('note').textContent='無法載入回放，請重新整理。'+e.message}
}
$('mode').onchange=()=>{location.hash=keys[+$('mode').value]}
window.addEventListener('hashchange',show)
show()
