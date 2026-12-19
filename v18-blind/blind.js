'use strict'
// Single V18 cohort. The shared map reads these variables from its host.
const $=id=>document.getElementById(id)
const fmt=x=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:2}):'—'
const css=k=>getComputedStyle(document.documentElement).getPropertyValue('--'+k).trim()
const colors=[css('west'),css('east')],road=css('road'),stress=false,sides=['西北','東南']
const goals=[0,0,200,45200,180200,585200]
let manifest,study,seeds=[],views=[],race=null,index=0,controller,sequence=0,playing=false,raf=0,lastTime=0,offset=0
const selectedView=()=>views[+$('view').value]||{room:-1}
const pass=s=>s.rcl5!=null&&s.rcl5<study.limit
const line=seed=>manifest[seed].v18.summary
const result=s=>s.rcl5!=null?'T'+fmt(s.rcl5)+(pass(s)?'':' 逾時'):'差 '+fmt(s.missing)+' 點'
const pairs=seed=>line(seed).filter(pass).length
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
function groups(){
 const rows=seeds.flatMap(line)
 const sets=[rows.filter(pass),rows.filter(p=>!pass(p))]
 const mean=(set,field)=>{
  const values=set.map(field).filter(Number.isFinite)
  return values.length?fmt(values.reduce((a,b)=>a+b,0)/values.length):'—'
 }
 const metrics=[
  ['首次升到 RCL 4 的 tick',p=>p.rcl4],
  ['3 → 4　主礦積貨',p=>p.from3?.mineGround],
  ['3 → 4　升級區空手率 %',p=>p.from3?.emptyPct],
  ['3 → 4　升級點 / tick',p=>p.from3?.upgrade],
  ['4 → 5　外礦回運 / tick',p=>p.from4?.haul],
  ['4 → 5　升級點 / tick',p=>p.from4?.upgrade],
  ['4 → 5　所需升級點 / tick',p=>p.required]
 ]
 $('cohorts').innerHTML='<table><thead><tr><th>起點平均值</th><th>達標 '+sets[0].length+'</th><th>逾時 '+sets[1].length+'</th></tr></thead><tbody>'+
  metrics.map(([title,field])=>'<tr><th scope="row">'+title+'</th>'+sets.map(set=>'<td>'+mean(set,field)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
 $('example').hidden=!seeds.includes(836950)
}
function summary(drawInfo){
 const total=seeds.length*2,ok=seeds.reduce((n,s)=>n+pairs(s),0),won=seeds.filter(s=>pairs(s)===2).length
 const complete=study.planned===seeds.length,need=study.stable
 const answer=complete?(ok>=need.seats&&won>=need.mapsBoth?'兩項達標':'未達雙目標'):'進行中'
 $('overall').innerHTML=[
  ['達標起點',ok+' / '+total,'目標 '+need.seats+' / '+study.planned*2],
  ['兩家都過關',won+' / '+seeds.length,'目標 '+need.mapsBoth+' / '+study.planned],
  [complete?'起點達標率':'已完成地圖',complete?fmt(100*ok/total)+'%':seeds.length+' / '+study.planned,answer]
 ].map(([title,note,extra])=>'<article class="lab-panel"><em>'+title+'</em><strong>'+note+'</strong><small>'+extra+'</small></article>').join('')
 const planned=drawInfo.seeds
 $('methodNote').textContent='鎖定原版後，排除 '+drawInfo.exclude.length+' 個已知種子，從六位數整數不重複抽出 '+planned.length+' 個。已驗證 '+seeds.length+' 場。依抽取順序為 '+planned.join('、')+'。'
 $('seed').replaceChildren(...seeds.map(id=>new Option(id,id)))
 groups()
 table()
}
function table(){
 const filtered=seeds.filter(s=>$('filter').value==='all'||String(pairs(s))===$('filter').value)
 $('rows').innerHTML='<div class="seedline hd"><span>地圖</span><span>西北 RCL 5</span><span>東南 RCL 5</span><span>結算 tick</span></div>'+
 (filtered.map(id=>'<div class="seedline" data-seed="'+id+'"><button data-room="0" aria-label="查看 '+id+' 全圖">'+id+'</button>'+
  line(id).map((s,i)=>'<button class="'+(pass(s)?'pass':'fail')+'" data-room="'+(i?9:1)+'" data-at="'+(s.rcl5??s.end)+'">'+result(s)+'</button>').join('')+
  '<small>'+fmt(manifest[id].v18.end)+'</small></div>').join('')||'<p>目前沒有符合條件的地圖。</p>')
 highlight()
}
function highlight(){
 for(const row of document.querySelectorAll('[data-seed]'))row.classList.toggle('chosen',row.dataset.seed===$('seed').value)
}
function options(r){
 views=[{room:-1,label:'九房全圖'},...r.rooms.map((label,room)=>({room,label}))]
 for(const [i,p] of r.players.entries()){
  const add=(kind,room,xy,name,idx)=>views.push({side:i,kind,room,x:xy[0],y:xy[1],idx,label:sides[i]+' · '+name})
  add('spawn',p.room,p.spawn,'孵化區');add('controller',p.room,r.controllers[p.room],'升級區')
  r.coords[p.target].forEach((xy,j)=>add('mine',p.target,xy,'外礦 '+(j+1),j))
 }
 $('view').replaceChildren(...views.map((v,i)=>new Option(v.label,i)))
}
function cards(f){
 $('teams').innerHTML=f.scores.map((s,i)=>{
   const m=line(race.seed)[i],team=i?'east':'west'
   const percent=Math.max(0,Math.min(100,((goals[s.rcl]||0)+s.progress)/goals[5]*100))
   const missing=Math.max(0,goals[5]-(goals[s.rcl]||0)-s.progress)
   const gauge=m.rcl5&&m.rcl5<=f.tick?'T'+fmt(m.rcl5)+' 首達 RCL 5':'尚差 '+fmt(missing)+' 點'
   const fields=[['存活單位',s.alive],['升級 WORK',s.work],['孵化池',s.bank+s.stored],['累計升級',s.upgrades],['累計外採',s.remoteHarvest],['累計回運',s.returned]]
   const jumps=[3,4,5].map(k=>'<button '+(m['rcl'+k]?'data-to="'+m['rcl'+k]+'"':'disabled')+'>L'+k+' '+(m['rcl'+k]?'T'+fmt(m['rcl'+k]):'未達')+'</button>').join('')
   return '<article class="team lab-panel"><div class="head"><h2 class="'+team+'">'+sides[i]+' <span>RCL '+s.rcl+'</span></h2><span>'+gauge+'</span></div>'+
    '<div class="gauge '+team+'"><i style="width:'+percent+'%"></i></div>'+
    '<div class="metrics">'+fields.map(([key,v])=>'<span>'+key+'<b>'+fmt(v)+'</b></span>').join('')+'</div>'+
    '<div class="milestones">'+jumps+'</div></article>'
 }).join('')
}
function phaseReport(){
 const rows=line(race.seed),stage=$('stage').value
 const records=rows.map(p=>p[stage])
 const stage4=stage==='from4'
 const detail=[
 ['本段經過 tick',(p,r)=>r?.ticks],
 ['外礦採量 / tick',(p,r)=>r?.remote],
 ['外礦回運 / tick',(p,r)=>r?.haul],
 ['孵化費 / tick',(p,r)=>r?.spawn],
 ['升級點 / tick',(p,r)=>r?.upgrade],
 ...(stage4?[['到期所需升級點 / tick',p=>p.required]]:[]),
 ['主礦平均積貨',(p,r)=>r?.mineGround],
 ['外房平均地面能源',(p,r)=>r?.outsideGround],
 ['升級區空手率 %',(p,r)=>r?.emptyPct]]
 $('details').innerHTML='<table><thead><tr><th>階段統計</th><th class="west">西北</th><th class="east">東南</th></tr></thead><tbody>'+
 detail.map(([k,fn])=>'<tr><td>'+k+'</td>'+rows.map((p,i)=>'<td>'+fmt(fn(p,records[i]))+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
 $('gaps').innerHTML=rows.map((p,i)=>{
   const d=p.from4?.upgrade
   const desc=!p.rcl4?'尚未到達 RCL 4':d==null||!Number.isFinite(p.required)?'無完整樣本':
    'T'+fmt(p.rcl4)+' 進入 RCL 4。每 tick 需要 '+fmt(p.required)+' 升級點，實得 '+fmt(d)+'。'
   return '<p><b class="'+(i?'east':'west')+'">'+sides[i]+'</b>　'+desc+'</p>'
 }).join('')
}
function chart(){
 if(!race)return
 const c=$('chart'),width=c.clientWidth,height=c.clientHeight
 if(!width||!height)return
 const scale=window.devicePixelRatio>1?2:1
 if(c.width!==width*scale||c.height!==height*scale){c.width=width*scale;c.height=height*scale}
 const g=c.getContext('2d'),max=race.maxUp,x=t=>40+(width-52)*t/race.end,y=v=>12+(height-38)*(1-v/max)
 g.setTransform(scale,0,0,scale,0,0);g.clearRect(0,0,width,height)
 g.font='11px monospace';g.textAlign='right'
 for(const [v,key] of [[0,'0'],[180200,'L4'],[585200,'L5']]){
  g.strokeStyle='#2a4356';g.beginPath();g.moveTo(40,y(v));g.lineTo(width-12,y(v));g.stroke()
  g.fillStyle='#a1bdcd';g.fillText(key,33,y(v)+3)
 }
 g.fillText('T'+fmt(race.end),width-9,height-4);g.textAlign='left';g.fillText('T1',40,height-4)
 for(let j=0;j<2;j++){
  g.strokeStyle=colors[j];g.lineWidth=2;g.beginPath();g.setLineDash(j?[5,3]:[])
  for(const f of race.frames)g.lineTo(x(f.tick),y(f.scores[j].upgrades))
  g.stroke()
 }
 g.setLineDash([]);g.strokeStyle='#f0f4ff';g.lineWidth=1;g.beginPath()
 const t=race.frames[index].tick
 g.moveTo(x(t),6);g.lineTo(x(t),height-22);g.stroke()
}
function render(){
 const f=race.frames[index]
 $('time').value='T'+fmt(f.tick);$('slider').value=index
 $('legend').textContent=$('layer').value==='heat'?'前 500 tick 車流　藍色稀疏　紅色密集':'○ 空車　● 載貨車　▲ 礦工　◇ 礦'
 $('tip').textContent=selectedView().room<0?'點房間放大，再點一次回到全圖。':'點地圖返回九房全圖。從視角選單可切換到礦口。'
 draw(race,f);cards(f);chart()
}
function url(){
 if(!race)return
 history.replaceState(null,'','#'+race.seed+'/'+race.frames[index].tick+'/'+$('view').value+'/'+$('layer').value+($('stage').value==='from3'?'/from3':''))
}
function pause(){
 cancelAnimationFrame(raf);playing=false;$('play').textContent='播放'
}
function at(t){return Math.max(0,race.frames.findLastIndex(f=>f.tick<=t))}
function show(i){
 if(!race)return
 pause();index=clamp(i,0,race.frames.length-1);render();url()
}
function run(now){
 if(!playing||!race)return
 offset=Math.min(race.end,offset+Math.min(120,now-lastTime)*+$('speed').value/1000)
 lastTime=now
 const i=at(offset)
 if(i!==index){index=i;render()}
 if(offset>=race.end){pause();url()}else raf=requestAnimationFrame(run)
}
async function loadMap(seed,t=10000,focus=0,layer='all'){
 pause()
 const id=++sequence
 controller?.abort()
 controller=new AbortController()
 $('seed').value=seed;highlight();$('note').textContent='讀取 '+seed+'…'
 const meta=manifest[seed].v18
 try{
  if(race?.seed!==seed){
   $('player').hidden=true
   const res=await fetch(meta.path,{signal:controller.signal})
   if(!res.ok)throw Error('HTTP '+res.status)
   const data=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).json()
   if(id!==sequence)return
   if(data.seed!==seed||data.variant!=='v18'||data.frames.at(-1).tick!==meta.end)throw Error('回放與成績不符')
   data.map=$('map');data.bg=background(data)
   data.maxUp=Math.max(605000,...data.frames.at(-1).scores.map(s=>s.upgrades))
   race=data
   options(data);phaseReport()
  }
  $('player').hidden=false;$('note').textContent=''
  $('view').value=views[focus]?focus:0
  $('layer').value=['heat','fleet','all'].includes(layer)?layer:'all'
  show(at(t))
 }catch(e){
  if(id!==sequence)return
  $('note').textContent='無法載入 '+seed+'，'+e.message+'　'
  const retry=document.createElement('button')
  retry.textContent='重試';retry.onclick=()=>loadMap(seed,t,focus,layer);$('note').append(retry)
 }
}
$('rows').onclick=async e=>{
 const button=e.target.closest('button[data-room]')
 if(!button)return
 const seed=+button.closest('[data-seed]').dataset.seed
 await loadMap(seed,+button.dataset.at||10000,+button.dataset.room)
 if(!$('player').hidden)$('picker').scrollIntoView()
}
$('play').onclick=()=>{
 if(playing){pause();url();return}
 if(index===race.frames.length-1)show(0)
 playing=true;lastTime=performance.now();offset=race.frames[index].tick
 $('play').textContent='暫停';raf=requestAnimationFrame(run)
}
$('player').addEventListener('click',e=>{
 const b=e.target.closest('[data-to]')
 if(b)show(at(+b.dataset.to))
})
$('map').onclick=e=>{
 const col=Math.min(2,Math.floor(e.offsetX*3/$('map').clientWidth)),row=Math.min(2,Math.floor(e.offsetY*3/$('map').clientHeight))
 $('view').value=selectedView().room<0?1+col+row*3:0
 render();url()
}
$('chart').onclick=e=>show(at((e.offsetX-40)/($('chart').clientWidth-52)*race.end))
$('next').onclick=()=>show(index+1);$('prev').onclick=()=>show(index-1)
$('slider').oninput=e=>show(+e.target.value)
$('seed').onchange=e=>loadMap(+e.target.value,race?.frames[index].tick||10000,0,$('layer').value)
$('filter').onchange=table;$('stage').onchange=()=>{phaseReport();url()}
$('view').onchange=$('layer').onchange=()=>{render();url()}
$('link').onclick=async()=>{
 url()
 try{await navigator.clipboard.writeText(location.href);$('link').textContent='已複製'}catch{$('link').textContent='請複製網址列'}
 setTimeout(()=>$('link').textContent='複製連結',1800)
}
window.addEventListener('resize',chart)
function start(){
 const [key,t,focus,layer,stage]=location.hash.slice(1).split('/')
 const anchor=['report','picker','method'].includes(key)?key:null
 const seed=seeds.includes(+key)?+key:seeds[0]
 $('stage').value=stage==='from3'?'from3':'from4'
 loadMap(seed,+t||10000,+focus||0,layer).then(()=>{
  if(!$('player').hidden)phaseReport()
  if(anchor)$(anchor).scrollIntoView()
  else if(+focus>0&&!$('player').hidden)$('picker').scrollIntoView()
 })
}
window.addEventListener('hashchange',()=>{if(seeds.length&&/^#\d+/.test(location.hash))start()})
;(async()=>{
 const [spec,data,drawInfo]=await Promise.all(['study.json','manifest.json','draw.json'].map(async f=>{
  const r=await fetch(f+location.search,{cache:'no-cache'})
  if(!r.ok)throw Error(f+' '+r.status)
  return r.json()
 }))
 study=spec;manifest=data
 seeds=study.seeds.map(Number)
 if(!seeds.length||seeds.some(s=>!drawInfo.seeds.includes(s)||!manifest[s]?.v18?.path||line(s).length!==2))throw Error('種子清單不符')
 summary(drawInfo);start()
})().catch(e=>{$('note').textContent='讀取資料失敗。'+e.message})
