'use strict'

const $=s=>document.querySelector(s)
const html=(s,x)=>{$(s).innerHTML=x}
const say=(s,x)=>{$(s).textContent=x}
const fmt=(n,p=0)=>Number(n.toFixed(p)).toLocaleString('en-US',{maximumFractionDigits:p})
const sign=(n,p=0)=>(Number(n.toFixed(p))>0?'+':'')+fmt(n,p)
const pct=n=>fmt(n*100,1)+'%'
const eps=1e-7
const values={
  upgrade:['累計升級',1,1.5,.05],
  units:['單位殘值',.5,1,.05],
  industry:['建設',.5,1,.05],
  defense:['防禦塔',.5,1,.05],
  rate:['展望時間',0,3000,50]
}
const keys=Object.keys(values)
const pairs={FE:['F','E'],FV:['F','VF'],EV:['E','VE'],FH:['F','HF'],EH:['E','HE']}
const labels={F:'V21.F',E:'V21.E',VE:'V10',VF:'V10',HF:'V18.C',HE:'V18.C'}
const title=k=>pairs[k].map(v=>labels[v]).join(' － ')
const rows=(obj,fn)=>Object.entries(obj).map(([k,v])=>fn(k,v)).join('')
const color=n=>n>eps?'mint':n< -eps?'red':''
const colored=(n,p=0)=>'<strong class="'+color(n)+'">'+sign(n,p)+'</strong>'
const mult=(k,v)=>k==='rate'?fmt(v)+' tick':'× '+v.toFixed(2)
const weight=k=>Number($('#'+k).value)
const clickRadio=(container,field,key)=>{
  $(container).querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',el.dataset[field]===key))
}

let report,pair='FE',mode='value',seriesA,seriesB
function controls(){
  html('#pairs',rows(pairs,k=>'<button data-pair="'+k+'">'+title(k)+'</button>'))
  html('#sliders',rows(values,(k,[name,normal,max,step])=>
    '<label><span class="row">'+name+'<small>0 – '+fmt(max,1)+'</small><output for="'+k+'"></output></span>'+
    '<input id="'+k+'" type="range" min="0" max="'+max+'" step="'+step+'" value="'+normal+'" aria-label="'+name+'"></label>'))
  html('#bridgePair',rows(report.drivers.bridge,k=>'<option value="'+k+'">'+title(k)+'</option>'))
  html('#seed',report.drivers.pressure.P.seats.map(r=>'<option value="'+r.seed+'/'+r.i+'">'+r.seed+' · 輪換 '+(r.i+1)+'</option>').join(''))
  $('#pairs').onclick=e=>{if(e.target.dataset.pair){pair=e.target.dataset.pair;compare()}}
  $('#modes').onclick=e=>{if(e.target.dataset.mode){mode=e.target.dataset.mode;draw()}}
  $('#sliders').oninput=draw
  $('#tick').oninput=draw
  $('#reset').onclick=()=>{for(const k of keys)$('#'+k).value=values[k][1];draw()}
  $('#end').onclick=()=>{$('#tick').value=12000;draw()}
  $('#swing').onclick=e=>{
    const {key,v}=e.target.dataset
    if(key){$('#'+key).value=v;draw();$('#'+key).focus({preventScroll:true})}
  }
  $('#period').onchange=$('#bridgePair').onchange=bridge
  $('#seed').onchange=links
  $('#chart').onpointerdown=e=>{$('#chart').setPointerCapture(e.pointerId);scrub(e)}
  $('#chart').onpointermove=e=>{if($('#chart').hasPointerCapture(e.pointerId))scrub(e)}
  $('#top').onclick=e=>{e.preventDefault();window.scrollTo(0,0);remember()}
  new ResizeObserver(()=>graph()).observe($('#chart'))
  window.addEventListener('hashchange',restore)
}

function restore(){
  const [tag,t,...rest]=location.hash.slice(1).split('/')
  const section=['sensitivity','ledger','patrol'].includes(tag)
  pair=Object.hasOwn(pairs,tag)?tag:'FE'
  $('#tick').value=Number.isFinite(+t)?+t:12000
  for(const [j,k] of keys.entries())$('#'+k).value=Number.isFinite(+rest[j])?+rest[j]:values[k][1]
  mode=['value','gap','pace'].includes(rest[5])?rest[5]:'value'
  compare(!section)
  if(section)$('#'+tag).scrollIntoView()
}
let timer
function remember(){
  clearTimeout(timer)
  const url='#'+[pair,$('#tick').value,...keys.map(weight),mode].join('/')
  if(location.hash!==url)history.replaceState(null,'',url)
}
function compare(save=true){
  clickRadio('#pairs','pair',pair)
  const [a,b]=pairs[pair]
  seriesA=report.series[a]
  seriesB=report.series[b]
  const x=report.sensitivity[pair],v=report.validation[pair]
  const order=keys.slice().sort((j,k)=>x.shares[k]-x.shares[j])
  const high=order[0]
  html('#lead','<b>'+title(pair)+'</b>　終局差距最受<span class="mint">'+(x.shares[high]>0?values[high][0]+'權重影響，解釋 '+pct(x.shares[high])+' 的差額變異':'各權重影響相同')+'</span>。點「差額」追蹤領先變化。')
  html('#sweep',fmt(x.n)+' 組設定裡，<b class="mint">'+labels[a]+'</b> 領先 '+fmt(x.wins)+' 組，<b class="blue">'+labels[b]+'</b> 領先 '+fmt(x.losses)+' 組，平手 '+fmt(x.ties)+' 組。')
  html('#shares',order.map(k=>measure(values[k][0],pct(x.shares[k]),x.shares[k])).join(''))
  say('#test','有效 '+v.n+' 段，另有 '+v.actualTies+' 段實際平手未列入。'+(v.hit===v.baselineHit?'兩種方法猜對一樣多。':'加入庫存後'+(v.hit>v.baselineHit?'多':'少')+'猜對 '+Math.abs(v.hit-v.baselineHit)+' 段。'))
  html('#hits',measure('庫存＋升級',v.hit+' / '+v.n,v.hit/(v.n||1))+measure('只看升級',v.baselineHit+' / '+v.n,v.baselineHit/(v.n||1),'blue'))
  say('#mapLead',labels[a]+' 領先組數')
  html('#maps tbody',x.maps.map(m=>'<tr><td>'+m.seed+'</td><td>'+colored(m.baseline,2)+'</td><td>'+fmt(m.wins)+' / '+fmt(x.n)+'</td><td>'+colored(m.omit,2)+'</td></tr>').join(''))
  const reversals=x.maps.filter(m=>m.omit*x.baseline<0)
  say('#robust','終局預設權重，差額為 '+title(pair)+'。'+(reversals.length?'若扣除 '+reversals.map(m=>m.seed).join(' 或 ')+'，領先方會改變。':'逐一扣除任一張圖，沒有出現領先方互換。'))
  draw(save)
}

function meter(text,ratio,tint='mint',split=false){
  const width=Math.abs(ratio)*(split?50:100)
  const left=split?50+Math.min(0,ratio*50):0
  return '<span class="meter"><span class="track" aria-hidden="true"><i class="'+tint+'" style="left:'+left+'%;width:'+width+'%"></i></span><output>'+text+'</output></span>'
}
function measure(name,...args){
  return '<div class="measure"><span>'+name+'</span>'+meter(...args)+'</div>'
}
const valuation=(s,w)=>keys.reduce((n,k)=>n+s[k]*w[k],s.liquid)
let plot,index
function draw(save=true){
  const tick=+$('#tick').value,w=Object.fromEntries(keys.map(k=>[k,weight(k)]))
  index=tick/250
  const a=seriesA[index],b=seriesB[index]
  const [left,right]=pairs[pair].map(k=>labels[k])
  for(const k of keys)say('output[for='+k+']',mult(k,w[k]))
  say('#time','T'+fmt(tick))
  say('#formula','經濟價值 ＝ 庫存能源 ＋ '+keys.map(k=>k==='rate'?'近期速率 × '+fmt(w.rate)+' tick':values[k][0]+' × '+w[k].toFixed(2)).join(' ＋ '))
  clickRadio('#modes','mode',mode)
  const A=seriesA.map(s=>valuation(s,w)),B=seriesB.map(s=>valuation(s,w))
  const gap=A[index]-B[index]
  html('#score',Math.abs(gap)<eps?'雙方價值相同':'<span class="'+(gap>0?'mint':'blue')+'">'+(gap>0?left:right)+' 領先 '+fmt(Math.abs(gap),2)+'</span><small>能源等值</small>')
  const pace=series=>series.map((x,i)=>i?(x-series[Math.max(i-4,0)])/(250*Math.min(4,i)):null)
  plot=mode==='gap'?[A.map((x,i)=>x-B[i])]:mode==='pace'?[pace(A),pace(B)]:[A,B]
  const legend=mode==='gap'?['差額 '+sign(gap,2)]:[left,right].map((name,i)=>{
    const n=plot[i][index]
    return name+'　'+(n===null?'—':fmt(n,2))
  })
  html('#legend',legend.map((v,i)=>'<b class="'+(i?'blue':'mint')+'">'+(i?'┄ ':'━ ')+v+'</b>').join(''))
  say('#chartNote',({value:'每 250 tick 記錄一次。點圖表或拖動時間軸選擇觀測點。',gap:left+' 減 '+right+'，零線上方代表 '+left+' 領先。',pace:'每 tick 價值增量，取近 1,000 tick 平均，開局用已有區間。上方仍為當期總值差。'})[mode]+(w.rate?'　已加入假設的未來產出。':''))
  graph()
  swing(a,b,w,gap,left,right)
  clearTimeout(timer)
  if(save!==false)timer=setTimeout(remember,100)
}

function swing(a,b,w,gap,left,right){
  const data=keys.map(k=>{
    const [name,,limit]=values[k]
    const d=a[k]-b[k],spread=Math.abs(d)*limit
    const zero=gap-d*w[k],end=zero+d*limit
    const crosses=Math.min(zero,end)< -eps&&Math.max(zero,end)>eps
    let result='不翻盤'
    if(crosses){
      const threshold=-zero/d
      const t=k==='rate'?fmt(threshold,1)+' tick':fmt(threshold,4)+' 倍'
      const v=Math.abs(gap)<eps?(Math.abs(zero)>Math.abs(end)?0:limit):gap*zero<0?0:limit
      result='約 '+t+' <button data-key="'+k+'" data-v="'+v+'" aria-label="將'+name+'設為'+v+'">'+(v?'試上限':'試下限')+'</button>'
    }else if(spread<eps)result='無影響'
    else if(Math.min(Math.abs(zero),Math.abs(end))<eps)result='邊界平手'
    return {k,name,d,spread,result,crosses}
  }).sort((u,v)=>v.spread-u.spread)
  const biggest=data[0],count=data.filter(r=>r.crosses).length
  const base=a.liquid-b.liquid
  say('#raw',left+' − '+right)
  html('#verdict',biggest.spread<eps?'兩方各項可調指標相同。':
    '<b class="mint">'+biggest.name+'</b> 最敏感。調到兩端，總差距相差 '+fmt(biggest.spread,2)+' 能源等值。'+
    (count?'有 '+count+' 項能單獨改變領先方。':'只調一項無法交換領先方。'))
  html('#swing tbody',data.map(({k,name,d,spread,result})=>
    '<tr><td>'+name+'</td><td data-label="原始差額">'+sign(d,k==='rate'?4:0)+(k==='rate'?' / tick':'')+'</td><td data-label="目前貢獻">'+colored(d*w[k],2)+'</td><td data-label="全範圍影響">'+
    meter(fmt(spread,2),spread/(biggest.spread||1))+'</td><td data-label="翻盤門檻">'+result+'</td></tr>').join(''))
  html('#offset','固定庫存差額 '+colored(base)+'，加上「目前貢獻」即為 '+left+' − '+right+' 總差額 '+colored(gap,2)+'。全範圍影響為原始差額絕對值乘以可調範圍，門檻以連續權重估算。')
}

let axis
function scrub(e){
  const x=e.clientX-$('#chart').getBoundingClientRect().left
  const t=Math.round(48*(x-axis.x)/axis.w)*250
  $('#tick').value=t
  draw()
}
function graph(){
  if(!plot)return
  const svg=$('#chart'),W=svg.clientWidth,H=svg.clientHeight
  if(!W)return
  const vals=plot.flat().filter(v=>v!==null)
  const lo=Math.min(0,...vals),hi=Math.max(0,...vals)
  const raw=(hi-lo||1)/4,exp=10**Math.floor(Math.log10(raw))
  const grid=[1,2,2.5,5,10].find(n=>n*exp>=raw)*exp
  const bottom=Math.floor(lo/grid),top=Math.ceil(hi/grid)||(bottom<0?0:1)
  const x0=W<400?46:57,w=W-x0-17,h=H-42
  axis={x:x0,w}
  const x=i=>x0+w*i/48,y=v=>15+h*(top-v/grid)/(top-bottom)
  const line=(u,v,s,t,c='var(--line)')=>'<line x1="'+u+'" y1="'+v+'" x2="'+s+'" y2="'+t+'" stroke="'+c+'"/>'
  const label=(u,v,t,anchor='middle')=>'<text x="'+u+'" y="'+v+'" text-anchor="'+anchor+'">'+t+'</text>'
  let marks=''
  for(let j=bottom;j<=top;j++){
    const v=j*grid,l=Math.abs(v)>=1000?fmt(v/1000,2)+'k':fmt(v,2)
    marks+=line(x0,y(v),x(48),y(v),j?'var(--line)':'#71859c')+label(x0-8,y(v)+4,l,'end')
  }
  for(let i=0;i<=48;i+=W<500?12:6){
    marks+=line(x(i),15,x(i),h+15)+label(x(i),H-4,i?i/4+'k':'0')
  }
  marks+=line(x(index),10,x(index),h+20,'var(--small)')
  const paths=plot.map((p,j)=>{
    const start=p[0]===null?1:0
    const path=p.slice(start).map((v,i)=>(i?'L':'M')+x(i+start)+','+y(v)).join('')
    const c=j?'var(--blue)':'var(--mint)'
    return '<path d="'+path+'" fill="none" stroke="'+c+'" stroke-width="2.5" stroke-linejoin="round" '+(j?'stroke-dasharray="6 4"':'')+'/>'+
      (p[index]===null?'':'<circle cx="'+x(index)+'" cy="'+y(p[index])+'" r="5" fill="'+c+'" stroke="var(--bg)" stroke-width="2"/>')
  }).join('')
  svg.innerHTML=marks+paths
  svg.setAttribute('aria-label',$('#chartNote').textContent+' '+$('#time').textContent+' '+$('#legend').textContent)
}

const categories={home:'主房採收',returned:'外礦回運',homeCars:'主房車費',remoteCars:'外礦車費',upgraderSpawn:'升級工孵化',otherSpawn:'其他孵化',build:'建造',repair:'維修',tower:'塔耗能',unresolved:'未解釋差額'}
function bridge(){
  const history=report.drivers.bridge[$('#bridgePair').value]
  const i=+$('#period').value,d=i<0?history.total:history.segments[i]
  const max=Math.max(1,...Object.keys(categories).map(k=>Math.abs(d[k])))
  html('#balance','兩種車費合計貢獻 '+colored(d.homeCars+d.remoteCars)+'，外礦回運 '+colored(d.returned)+'。最終升級差額 '+colored(d.upgrade)+'，其中升級工 '+colored(d.u)+'，其他角色 '+colored(d.nonU)+'。')
  html('#drivers',rows(categories,(k,name)=>measure(name,colored(d[k]),d[k]/max,color(d[k]),true)))
  links()
}
const replay=(v,seat,t)=>'../v21f/#'+v+'/'+seat+'/'+t+'/-1'
function links(){
  const seat=$('#seed').value,t=+$('#period').value
  for(const v of ['E','F'])$('#'+v).href=replay(v,seat,t<0?12000:(t+1)*3000)
  $('#B').href=replay('B',seat,6000)
  html('#pressure tbody',rows(report.drivers.pressure,(v,d)=>
    '<tr><td>'+('PH'.includes(v)?'V21.F':'V10')+'</td><td>ATTACK × '+('PT'.includes(v)?1:3)+'</td><td>'+colored(-d.lostReturned)+'</td><td>'+
    colored(-d.lostUpgrade)+'</td><td>'+fmt(d.damage)+'</td><td>'+fmt(d.kills)+'</td><td><a href="'+replay(v,seat,4200)+'">看追兵 ↗</a></td></tr>'))
  say('#patrolNote','追兵回放沿用上方所選地圖 '+seat.split('/')[0]+'，跳至 T4,200。表內數字維持三席合計。')
}

async function init(){
  try{
    const response=await fetch('report.json')
    if(!response.ok)throw Error('HTTP '+response.status)
    report=await response.json()
    $('#report').hidden=false
    controls()
    const q=report.focus,s=report.sensitivity.FE
    html('#focus','F 的總值差為 '+colored(s.baseline,1)+'。差距最大的是 '+q.seed+'，單圖 '+colored(q.gap,1)+'，扣掉它後為 '+colored(q.omit,1)+'。這張圖最後 3,000 tick 的外車支出變化為 '+colored(q.lateCars)+'，回運差 '+colored(q.lateReturn)+'，升級差 '+colored(q.lateUpgrade)+'。')
    html('#cash','三席中，Spawn 與 Extension 合計能源差 '+colored(q.bank)+'，單位攜帶能源差 '+colored(q.cargo)+'。若完全不計攜帶能源，其他權重不變，總值差為 '+colored(s.baseline-q.cargo,1)+'。')
    bridge()
    restore()
  }catch(e){
    $('#report').hidden=true
    say('#lead','')
    say('#error','無法讀取實驗報告，請重新整理。'+e.message)
  }finally{
    document.body.setAttribute('aria-busy','false')
  }
}
init()
